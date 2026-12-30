// Server entry point - Restart trigger
const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const connectDB = require("./config/db");
const { PORT, origins, allowsOrigin } = require("./config/env");
const { initChatSocket } = require("./modules/chats/chat.socket");

// ─── Create HTTP Server ────────────────────────────────────

const server = http.createServer(app);

// ─── Setup Socket.IO ───────────────────────────────────────

const io = new Server(server, {
  allowRequest: (req, done) => done(null, allowsOrigin(req.headers.origin)),
  cors: {
    origin: origins,
    methods: ["GET", "POST"],
  },
});

// Make io accessible in routes (for emitting events from controllers)
app.set("io", io);

// Initialize chat socket handlers
initChatSocket(io);

// ─── Start Server ──────────────────────────────────────────

const start = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Start listening
    server.listen(PORT, () => {
      console.log(`\n🚀 Xchango Server running on port ${PORT}`);
      console.log(`📡 Health check: http://localhost:${PORT}/health`);
      console.log(`📚 API base: http://localhost:${PORT}/api\n`);
    });
  } catch (error) {
    console.error("Failed to start server.");
    process.exit(1);
  }
};

start();
