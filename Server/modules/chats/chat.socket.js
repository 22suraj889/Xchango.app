const { verifyAccessToken } = require("../../config/jwt");
const { Chat, Message } = require("./chat.model");
const { origins, allowsOrigin } = require("../../config/env");
const { accessCookie } = require("../../utils/webSession");

// Android supplies its own Origin. The native marker selects token-only
// authentication and never grants access to ambient browser credentials.
function socketClient(headers) {
  if (headers["x-xchango-client"] === "native" || headers.origin === undefined) return "native";
  return allowsOrigin(headers.origin) ? "web" : null;
}

const socketOptions = {
  allowRequest: (req, done) => done(null, Boolean(socketClient(req.headers))),
  cors: { origin: origins, credentials: true, methods: ["GET", "POST"] },
};

/**
 * Initialize Socket.IO chat handlers.
 * Call this once from server.js with the io instance.
 */
const validId = value => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

const initChatSocket = (io) => {
  // Authenticate socket connections using access token
  io.use((socket, next) => {
    const headers = socket.handshake.headers || {};
    const client = socketClient(headers);
    if (!client) return next(new Error("Origin not allowed"));
    const token = client === "web" ? accessCookie(headers) : socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    try {
      const decoded = verifyAccessToken(token);
      if (!validId(decoded.userId) || !Number.isFinite(decoded.exp)) {
        return next(new Error("Invalid session"));
      }
      socket.user = { userId: decoded.userId, exp: decoded.exp };
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    // Closing the transport lets the client reconnect with a renewed token.
    const expires = setTimeout(() => socket.conn.close(),
      Math.max(0, socket.user.exp * 1000 - Date.now())).unref();

    // Join user's personal room for notifications
    socket.join(`user:${socket.user.userId}`);

    // ─── Join a chat room ──────────────────────────────

    socket.on("join-chat", async (chatId) => {
      if (!validId(chatId)) return;
      try {
        // Verify user is a participant
        const chat = await Chat.findOne({
          _id: chatId,
          participants: socket.user.userId,
        });

        if (chat) {
          socket.join(`chat:${chatId}`);
          socket.emit("joined-chat", { chatId });
        } else {
          socket.emit("error", { message: "Chat not found" });
        }
      } catch (error) {
        socket.emit("error", { message: "Failed to join chat" });
      }
    });

    // ─── Leave a chat room ─────────────────────────────

    socket.on("leave-chat", (chatId) => {
      if (!validId(chatId)) return;
      socket.leave(`chat:${chatId}`);
    });

    // ─── Send a message via socket ─────────────────────

    socket.on("send-message", async payload => {
      try {
        const { chatId, text } = payload || {};
        if (!validId(chatId) || typeof text !== "string" || text.length > 5000 || !text.trim()) return;

        // Verify user is a participant
        const chat = await Chat.findOne({
          _id: chatId,
          participants: socket.user.userId,
        });

        if (!chat) {
          return socket.emit("error", { message: "Chat not found" });
        }

        // Create and save message
        const message = new Message({
          chat: chatId,
          sender: socket.user.userId,
          text: text.trim(),
        });

        await message.save();

        // Update chat's lastMessage
        chat.lastMessage = {
          text: text.trim(),
          sender: socket.user.userId,
          timestamp: new Date(),
        };
        await chat.save();

        await message.populate("sender", "username profilePicture");

        // Broadcast to all users in the chat room
        io.to(`chat:${chatId}`).emit("new-message", {
          chatId,
          message,
        });
      } catch (error) {
        socket.emit("error", { message: "Failed to send message" });
      }
    });

    // ─── Typing indicators ─────────────────────────────

    socket.on("typing", payload => {
      const chatId = payload?.chatId;
      if (!validId(chatId) || !socket.rooms.has(`chat:${chatId}`)) return;
      socket.to(`chat:${chatId}`).emit("typing", {
        chatId,
        userId: socket.user.userId,
      });
    });

    socket.on("stop-typing", payload => {
      const chatId = payload?.chatId;
      if (!validId(chatId) || !socket.rooms.has(`chat:${chatId}`)) return;
      socket.to(`chat:${chatId}`).emit("stop-typing", {
        chatId,
        userId: socket.user.userId,
      });
    });

    // ─── Disconnect ────────────────────────────────────

    socket.on("disconnect", () => {
      clearTimeout(expires);
    });
  });
};

module.exports = { initChatSocket, socketOptions };
