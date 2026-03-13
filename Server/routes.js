const express = require("express");
const router = express.Router();

// Import module routes
const authRoutes = require("./modules/auth/auth.routes");
const userRoutes = require("./modules/users/user.routes");
const itemRoutes = require("./modules/items/item.routes");
const exchangeRoutes = require("./modules/exchanges/exchange.routes");
const chatRoutes = require("./modules/chats/chat.routes");
const notificationRoutes = require("./modules/notifications/notification.routes");
const helpRoutes = require("./modules/help/help.routes");

// Mount module routes
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/items", itemRoutes);
router.use("/exchanges", exchangeRoutes);
router.use("/chats", chatRoutes);
router.use("/notifications", notificationRoutes);
router.use("/help", helpRoutes);

module.exports = router;
