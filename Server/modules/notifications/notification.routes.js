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

// All notification routes require authentication
router.use(auth);

router.get("/", getNotifications);
router.get("/unread-count", getUnreadCount);
router.put("/read-all", markAllRead);
router.put("/:id/read", markRead);
router.delete("/:id", deleteNotification);

module.exports = router;
