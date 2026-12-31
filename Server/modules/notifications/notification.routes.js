const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  deleteNotification,
} = require("./notification.controller");

// All notification routes return 401 for a missing, invalid or expired access token.
router.use(auth);

// Query page and limit (default 20, max 50) for the caller's newest notifications and pagination.
router.get("/", getNotifications);

// No parameters. Returns unreadCount for the signed-in account only.
router.get("/unread-count", getUnreadCount);

// No IDs needed. Confirms all of the caller's notifications are read, even if none changed.
router.put("/read-all", markAllRead);

// Mark id as read and return the updated notification. Missing or unowned IDs return 404.
router.put("/:id/read", markRead);

// Delete by id and confirm removal. Missing or unowned IDs return 404.
router.delete("/:id", deleteNotification);

module.exports = router;
