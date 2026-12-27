const Exchange = require("./exchange.model");
const Item = require("../items/item.model");
const Chat = require("../chats/chat.model").Chat;
const { createNotification } = require("../notifications/notification.controller");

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

    await exchange.save();

    // Mark items as PENDING
    await Promise.all([
      Item.findByIdAndUpdate(requestedItemId, { status: "PENDING" }),
      Item.findByIdAndUpdate(offeredItemId, { status: "PENDING" }),
    ]);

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

    if (exchange.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        error: "This exchange is no longer pending.",
      });
    }

    const [requestedItem, offeredItem] = await Promise.all([
      Item.findById(exchange.requestedItem),
      Item.findById(exchange.offeredItem),
    ]);
    if (!requestedItem || !offeredItem) {
      return res.status(400).json({
        success: false,
        error: "One or both items are no longer available.",
      });
    }

    exchange.requestedItemName =
      exchange.requestedItemName || requestedItem.name;
    exchange.offeredItemName = exchange.offeredItemName || offeredItem.name;

    // Update exchange status
    exchange.status = "ACCEPTED";
    await exchange.save();

    // Exchanged listings are no longer available to either user or in search.
    await Item.deleteMany({
      _id: { $in: [exchange.requestedItem, exchange.offeredItem] },
    });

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
      exchange,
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

    if (exchange.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        error: "This exchange is no longer pending.",
      });
    }

    // Update status
    exchange.status = "DELETED";
    await exchange.save();

    // Revert items back to AVAILABLE
    await Promise.all([
      Item.findByIdAndUpdate(exchange.requestedItem, { status: "AVAILABLE" }),
      Item.findByIdAndUpdate(exchange.offeredItem, { status: "AVAILABLE" }),
    ]);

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
      .populate("requestedItem", "name images worth address")
      .populate("offeredItem", "name images worth address")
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
      .populate("requestedItem", "name images worth address")
      .populate("offeredItem", "name images worth address")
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
