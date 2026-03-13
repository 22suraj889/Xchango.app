const Notification = require("./notification.model");

// ─── Create Notification (internal helper) ─────────────────

const createNotification = async (userId, type, title, body, data = {}) => {
  try {
    const notification = new Notification({
      user: userId,
      type,
      title,
      body,
      data,
    });

    await notification.save();

    // Emit via Socket.IO if available (will be set on app)
    // This is handled in server.js by passing io as app setting
    return notification;
  } catch (error) {
    console.error("Failed to create notification:", error.message);
  }
};

// ─── Get Notifications ─────────────────────────────────────

const getNotifications = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [notifications, total] = await Promise.all([
      Notification.find({ user: req.user.userId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments({ user: req.user.userId }),
    ]);

    res.json({
      success: true,
      notifications,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Unread Count ──────────────────────────────────────

const getUnreadCount = async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({
      user: req.user.userId,
      read: false,
    });

    res.json({
      success: true,
      unreadCount: count,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Mark as Read ──────────────────────────────────────────

const markRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user.userId },
      { read: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        error: "Notification not found.",
      });
    }

    res.json({
      success: true,
      notification,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Mark All as Read ──────────────────────────────────────

const markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { user: req.user.userId, read: false },
      { read: true }
    );

    res.json({
      success: true,
      message: "All notifications marked as read.",
    });
  } catch (error) {
    next(error);
  }
};

// ─── Delete Notification ───────────────────────────────────

const deleteNotification = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      user: req.user.userId,
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        error: "Notification not found.",
      });
    }

    res.json({
      success: true,
      message: "Notification deleted.",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createNotification,
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  deleteNotification,
};
