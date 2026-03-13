const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  getChats,
  getMessages,
  sendMessage,
  markSeen,
  getUnreadCount,
} = require("./chat.controller");

// All chat routes require authentication
router.use(auth);

router.get("/", getChats);
router.get("/unread-count", getUnreadCount);
router.get("/:chatId/messages", getMessages);
router.post("/:chatId/messages", sendMessage);
router.put("/:chatId/seen", markSeen);

module.exports = router;
