const Exchange = require("./exchange.model");
const { queueEmail, dispatchEmail } = require("./acceptanceEmail");
const Item = require("../items/item.model");
const Chat = require("../chats/chat.model").Chat;
const { createNotification } = require("../notifications/notification.controller");

// Standalone MongoDB can atomically claim one item at a time. Always claim
// the lower id first so reverse offers cannot each lock half of the pair.
const reserveAndSave = async (exchange, items) => {
  const ordered = [...items].sort((a, b) => a.id.localeCompare(b.id));
  let saved = false;
  try {
    for (const item of ordered) {
      const claim = await Item.updateOne(
        {
          _id: item._id,
          owner: item.owner,
          status: "AVAILABLE",
          isForExchange: { $ne: false },
        },
        { $set: { status: "PENDING", pendingExchange: exchange._id } }
      );
      if (!claim.matchedCount) return false;
    }
    try {
      await exchange.save();
      saved = true;
    } catch (error) {
      // A lost write acknowledgement can look like a failed insert.
      saved = Boolean(await Exchange.exists({ _id: exchange._id }));
      throw error;
    }
    return true;
  } finally {
    // A losing request must never release another request's reservation.
    if (!saved) {
      await Item.updateMany(
        {
          _id: { $in: items.map((item) => item._id) },
          status: "PENDING",
          pendingExchange: exchange._id,
        },
        { $set: { status: "AVAILABLE" }, $unset: { pendingExchange: 1 } }
      );
    }
  }
};

// Only the winner of a concurrent accept/cancel may mutate the items.
const finishPending = async (exchange, status) => {
  const reserved = {
    status: "PENDING",
    // Older pending exchanges predate the reservation field.
    pendingExchange: { $in: [exchange._id, null] },
    $or: [
      { _id: exchange.requestedItem, owner: exchange.owner },
      { _id: exchange.offeredItem, owner: exchange.requester },
    ],
  };
  const changes = { status };
  if (status === "ACCEPTED") {
    // Capture names for older requests before their listings disappear.
    const pair = await Item.find(reserved).select("name");
    if (pair.length !== 2) return null;
    const requested = pair.find(item => item._id.equals(exchange.requestedItem));
    const offered = pair.find(item => item._id.equals(exchange.offeredItem));
    changes.requestedItemName = exchange.requestedItemName || requested.name;
    changes.offeredItemName = exchange.offeredItemName || offered.name;
    const job = queueEmail();
    if (job) changes.acceptanceEmail = job;
  }

  const updated = await Exchange.findOneAndUpdate(
    { _id: exchange._id, status: "PENDING" },
    { $set: changes },
    { returnDocument: "after" }
  );
  if (!updated) return null;

  if (status === "ACCEPTED") {
    const result = await Item.deleteMany(reserved);
    if (result.deletedCount !== 2) {
      throw new Error("Could not remove both reserved exchange items.");
    }
  } else {
    await Item.updateMany(reserved, {
      $set: { status: "AVAILABLE" },
      $unset: { pendingExchange: 1 },
    });
  }
  return updated;
};

// ─── Create Exchange Request ───────────────────────────────

const createRequest = async (req, res, next) => {
  try {
    const { requestedItemId, offeredItemId } = req.body;

    if (!requestedItemId || !offeredItemId) {
      return res.status(400).json({
        success: false,
        error: "Both requestedItemId and offeredItemId are required.",
      });
    }

    // Fetch both items
    const [requestedItem, offeredItem] = await Promise.all([
      Item.findById(requestedItemId),
      Item.findById(offeredItemId),
    ]);

    if (!requestedItem || !offeredItem) {
      return res.status(404).json({
        success: false,
        error: "One or both items not found.",
      });
    }

    // Cannot request your own item
    if (requestedItem.owner.toString() === req.user.userId) {
      return res.status(400).json({
        success: false,
        error: "You cannot request your own item.",
      });
    }

    // Must own the offered item
    if (offeredItem.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: "You can only offer items that you own.",
      });
    }

    // Check items are available
    if (requestedItem.status !== "AVAILABLE") {
      return res.status(400).json({
        success: false,
        error: "Requested item is not available for exchange.",
      });
    }

    if (offeredItem.status !== "AVAILABLE") {
      return res.status(400).json({
        success: false,
        error: "Offered item is not available for exchange.",
      });
    }

    if (requestedItem.isForExchange === false || offeredItem.isForExchange === false) {
      return res.status(400).json({
        success: false,
        error: "Both items must be listed for exchange.",
      });
    }

    // Create exchange request
    const exchange = new Exchange({
      requester: req.user.userId,
      requestedItem: requestedItemId,
      offeredItem: offeredItemId,
      requestedItemName: requestedItem.name,
      offeredItemName: offeredItem.name,
      owner: requestedItem.owner,
    });

    if (!(await reserveAndSave(exchange, [requestedItem, offeredItem]))) {
      return res.status(400).json({
        success: false,
        error: "One or both items are no longer available for exchange.",
      });
    }

    // Notify item owner
    await createNotification(
      requestedItem.owner,
      "EXCHANGE_REQUEST",
      "New Exchange Request",
      `Someone wants to exchange "${offeredItem.name}" for your "${requestedItem.name}".`,
      { exchangeId: exchange._id }
    );

    // Populate and return
    await exchange.populate([
      { path: "requestedItem", select: "name images worth" },
      { path: "offeredItem", select: "name images worth" },
      { path: "requester", select: "username profilePicture" },
      { path: "owner", select: "username profilePicture" },
    ]);

    res.status(201).json({
      success: true,
      message: "Exchange request created.",
      exchange,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Accept Exchange Request ───────────────────────────────

const acceptRequest = async (req, res, next) => {
  try {
    const { exchangeId } = req.body;

    if (!exchangeId) {
      return res.status(400).json({
        success: false,
        error: "Exchange ID is required.",
      });
    }

    const exchange = await Exchange.findById(exchangeId);

    if (!exchange) {
      return res.status(404).json({
        success: false,
        error: "Exchange request not found.",
      });
    }

    // Only the owner can accept
    if (exchange.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: "Only the item owner can accept exchange requests.",
      });
    }

    const accepted = await finishPending(exchange, "ACCEPTED");
    if (!accepted) {
      return res.status(400).json({
        success: false,
        error: "The exchange is no longer pending or its items are unavailable.",
      });
    }

    // Delivery is independent of chat creation and the HTTP response.
    dispatchEmail(accepted._id);

    // Create a chat between the two users
    const chat = new Chat({
      participants: [exchange.owner, exchange.requester],
      exchange: exchange._id,
      lastMessage: {
        text: "Exchange request accepted! You can now discuss the details here.",
        sender: exchange.owner,
        timestamp: new Date(),
      },
    });
    await chat.save();

    // Create the initial system-like message in the chat
    const Message = require("../chats/chat.model").Message;
    await new Message({
      chat: chat._id,
      sender: exchange.owner,
      text: "Exchange request accepted! You can now discuss the details here.",
    }).save();

    // Notify the requester
    await createNotification(
      exchange.requester,
      "EXCHANGE_ACCEPTED",
      "Exchange Accepted!",
      "Your exchange request has been accepted. A chat has been created for you to discuss details.",
      { exchangeId: exchange._id, chatId: chat._id }
    );

    res.json({
      success: true,
      message: "Exchange accepted. Chat created.",
      exchange: accepted,
      chatId: chat._id,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Delete (Reject) Exchange Request ──────────────────────

const deleteRequest = async (req, res, next) => {
  try {
    const { exchangeId } = req.body;

    if (!exchangeId) {
      return res.status(400).json({
        success: false,
        error: "Exchange ID is required.",
      });
    }

    const exchange = await Exchange.findById(exchangeId);

    if (!exchange) {
      return res.status(404).json({
        success: false,
        error: "Exchange request not found.",
      });
    }

    // Owner or requester can delete/reject
    const isOwner = exchange.owner.toString() === req.user.userId;
    const isRequester = exchange.requester.toString() === req.user.userId;

    if (!isOwner && !isRequester) {
      return res.status(403).json({
        success: false,
        error: "You are not authorized to delete this exchange.",
      });
    }

    if (!(await finishPending(exchange, "DELETED"))) {
      return res.status(400).json({
        success: false,
        error: "This exchange is no longer pending.",
      });
    }

    res.json({
      success: true,
      message: "Exchange request deleted.",
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Active Exchanges ──────────────────────────────────

const getActiveExchanges = async (req, res, next) => {
  try {
    const exchanges = await Exchange.find({
      $or: [
        { owner: req.user.userId },
        { requester: req.user.userId },
      ],
      status: "PENDING",
    })
      .populate("requestedItem", "name images worth city state")
      .populate("offeredItem", "name images worth city state")
      .populate("requester", "username profilePicture")
      .populate("owner", "username profilePicture")
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      exchanges,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Exchange History (Last 7 Days) ────────────────────

const getExchangeHistory = async (req, res, next) => {
  try {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const exchanges = await Exchange.find({
      $or: [
        { owner: req.user.userId },
        { requester: req.user.userId },
      ],
      status: { $in: ["ACCEPTED", "DELETED"] },
      updatedAt: { $gte: oneWeekAgo },
    })
      .populate("requestedItem", "name images worth city state")
      .populate("offeredItem", "name images worth city state")
      .populate("requester", "username profilePicture")
      .populate("owner", "username profilePicture")
      .sort({ updatedAt: -1 })
      .lean();

    res.json({
      success: true,
      exchanges,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRequest,
  acceptRequest,
  deleteRequest,
  getActiveExchanges,
  getExchangeHistory,
};
