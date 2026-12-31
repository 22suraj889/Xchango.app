const { Types } = require("mongoose");
const { Chat, Message } = require("./chat.model");
const { operationId, saveOperation } = require("../../utils/operation");

// ─── Get User's Chats ──────────────────────────────────────

const getChats = async (req, res, next) => {
  try {
    const chats = await Chat.find({
      participants: req.user.userId,
    })
      .populate("participants", "username profilePicture")
      .populate("exchange", "status")
      .sort({ "lastMessage.timestamp": -1 })
      .lean();

    if (!chats.length) return res.json({ success: true, chats });

    // Count only this user's chats in one query. Aggregation does not cast JWT strings.
    const counts = await Message.aggregate([
      {
        $match: {
          chat: { $in: chats.map(chat => chat._id) },
          sender: { $ne: new Types.ObjectId(req.user.userId) },
          seen: false,
        },
      },
      { $group: { _id: "$chat", count: { $sum: 1 } } },
    ]);
    const unread = new Map(counts.map(row => [String(row._id), row.count]));

    res.json({
      success: true,
      chats: chats.map(chat => ({ ...chat, unreadCount: unread.get(String(chat._id)) ?? 0 })),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Messages for a Chat ───────────────────────────────

const getMessages = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    // Verify user is a participant
    const chat = await Chat.findOne({
      _id: chatId,
      participants: req.user.userId,
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        error: "Chat not found.",
      });
    }

    const [messages, total] = await Promise.all([
      Message.find({ chat: chatId })
        .select("+operationId")
        .populate("sender", "username profilePicture")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments({ chat: chatId }),
    ]);

    for (const message of messages) {
      if (String(message.sender?._id) !== String(req.user.userId)) delete message.operationId;
    }
    res.json({
      success: true,
      messages,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Send Message ──────────────────────────────────────────

const sendMessage = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({
        success: false,
        error: "Message text is required.",
      });
    }

    // Verify user is a participant
    const chat = await Chat.findOne({
      _id: chatId,
      participants: req.user.userId,
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        error: "Chat not found.",
      });
    }

    // Create message
    const candidate = new Message({
      chat: chatId,
      sender: req.user.userId,
      text: text.trim(),
      operationId: operationId(req.body.operationId),
    });

    const { saved: message, created } = await saveOperation(candidate, "sender",
      existing => existing.chat.equals(candidate.chat) && existing.text === candidate.text);
    if (!created) {
      await message.populate("sender", "username profilePicture");
      return res.status(201).json({ success: true, message });
    }

    // Update chat's lastMessage
    chat.lastMessage = {
      text: text.trim(),
      sender: req.user.userId,
      timestamp: new Date(),
    };
    await chat.save();

    await message.populate("sender", "username profilePicture");

    // Emit real-time event via Socket.IO (if available)
    const io = req.app.get("io");
    if (io) {
      io.to(`chat:${chatId}`).emit("new-message", {
        chatId,
        message: message.toObject({ useProjection: true }),
      });
    }

    res.status(201).json({
      success: true,
      message: message.toObject({ useProjection: true }),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Mark Messages as Seen ─────────────────────────────────

const markSeen = async (req, res, next) => {
  try {
    const { chatId } = req.params;

    // Verify user is a participant
    const chat = await Chat.findOne({
      _id: chatId,
      participants: req.user.userId,
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        error: "Chat not found.",
      });
    }

    // Older clients send an empty request. New clients acknowledge only
    // messages they received, so a racing delivery stays unread.
    const filter = {
      chat: chatId,
      sender: { $ne: req.user.userId },
      seen: false,
    };
    const { messageIds } = req.body || {};
    if (messageIds !== undefined) {
      if (
        !Array.isArray(messageIds) ||
        messageIds.length === 0 ||
        messageIds.length > 100 ||
        !messageIds.every(id => typeof id === "string" && /^[a-f\d]{24}$/i.test(id))
      ) {
        return res.status(400).json({
          success: false,
          error: "Provide between 1 and 100 valid message IDs.",
        });
      }
      filter._id = { $in: messageIds };
    }
    const result = await Message.updateMany(filter, { seen: true });

    // Emit seen event via Socket.IO
    const io = req.app.get("io");
    if (io && result.modifiedCount) {
      io.to(`chat:${chatId}`).emit("messages-seen", {
        chatId,
        seenBy: req.user.userId,
      });
    }

    res.json({
      success: true,
      message: "Messages marked as seen.",
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Total Unread Count ────────────────────────────────

const getUnreadCount = async (req, res, next) => {
  try {
    // Get all chats the user is part of
    const chats = await Chat.find({
      participants: req.user.userId,
    }).select("_id");

    const chatIds = chats.map((c) => c._id);

    const unreadCount = await Message.countDocuments({
      chat: { $in: chatIds },
      sender: { $ne: req.user.userId },
      seen: false,
    });

    res.json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getChats,
  getMessages,
  sendMessage,
  markSeen,
  getUnreadCount,
};
