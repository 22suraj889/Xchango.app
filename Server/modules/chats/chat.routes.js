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

// All chat routes return 401 for a missing, invalid or expired access token.
router.use(auth);

// No filters needed. Returns the caller's chats by latest message with unreadCount per conversation.
router.get("/", getChats);

// No parameters. Returns unreadCount across the caller's chats, excluding their own messages.
router.get("/unread-count", getUnreadCount);

// Participants get newest-first messages and pagination for chatId. Query page (starts at 1) and limit
// (default 50, max 100). Missing chats and chats outside the caller's membership return 404.
router.get("/:chatId/messages", getMessages);

// Participants submit text for chatId and receive the saved message (201). Blank text returns 400.
// An optional operationId (UUID v4) identifies one send per sender. Repeating
// it returns the same message without a second event. Changing chat or text
// returns 409. Only the sender can see the ID in message history.
// Missing or inaccessible chats return 404.
router.post("/:chatId/messages", sendMessage);

// Participants receive confirmation for incoming messages seen in chatId. Supply 1-100 messageIds
// (400 for invalid lists) or omit to mark all incoming messages. Inaccessible chats return 404.
router.put("/:chatId/seen", markSeen);

module.exports = router;
