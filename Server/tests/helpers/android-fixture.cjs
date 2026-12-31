// Run in the Android test process only. Configure the app before importing routes
// so local credentials and external geocoding or delivery providers stay unused.
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const host = "127.0.0.1";
const port = 5016;
const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWYsAAAAASUVORK5CYII=";

async function startFixture() {
  if (mongoose.connection.readyState || require.cache[require.resolve("../../config/env")]) {
    throw new Error("Start the Android fixture in a fresh Node process.");
  }
  const database = "xc_android_" + randomUUID().replaceAll("-", "");
  const uri = "mongodb://" + host + ":27017/" + database;
  Object.assign(process.env, {
    NODE_ENV: "test", MONGODB_URI: uri, DOTENV_CONFIG_QUIET: "true",
    JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
    JWT_VERIFICATION_SECRET: randomUUID(), JWT_ACCESS_EXPIRY: "15m",
    ALLOWED_ORIGINS: "http://localhost:8081,http://127.0.0.1:8081",
    RESEND_API_KEY: "", OTP_EMAIL_FROM: "", MSG91_AUTH_KEY: "",
    DISTANCE_MATRIX_GEOCODING_API_KEY: "", DISTANCE_MATRIX_GEOCODING_URL: "",
  });
  const location = { type: "Point", coordinates: [77.21, 28.63] };
  require("../../utils/geo.util").geocodeAddress = async () => location;
  const app = require("../../app");
  const User = require("../../modules/auth/auth.model");
  const Item = require("../../modules/items/item.model");
  const Exchange = require("../../modules/exchanges/exchange.model");
  const { Chat, Message } = require("../../modules/chats/chat.model");
  const { initChatSocket, socketOptions } = require("../../modules/chats/chat.socket");

  let offline = false;
  let listingsOffline = false;
  let messagePosts = null;
  let afterHeaders = false;
  const server = http.createServer((req, res) => {
    if (listingsOffline && req.method === "GET" && req.url === "/api/items/mine") {
      req.destroy();
      return;
    }
    // Fault injection is confined to this disposable loopback server. Let the
    // controller commit normally, then close before returning the first reply.
    if (messagePosts !== null && req.method === "POST" &&
        /^\/api\/chats\/[^/]+\/messages$/.test(req.url) && ++messagePosts === 1) {
      res.end = () => {
        if (!afterHeaders) return res.destroy();
        res.flushHeaders();
        setTimeout(() => res.destroy(), 50);
      };
    }
    app(req, res);
  });
  const io = new Server(server, {
    ...socketOptions,
    allowRequest(req, done) {
      if (offline) return done("Simulated outage", false);
      socketOptions.allowRequest(req, done);
    },
  });
  app.set("io", io);
  initChatSocket(io);

  async function close() {
    await new Promise(resolve => io.close(resolve));
    const db = mongoose.connection;
    if (db.readyState !== 1) return;
    try {
      if (db.host !== host || db.name !== database || !/^xc_android_[a-f0-9]{32}$/.test(database)) {
        throw new Error("Refusing to drop an unexpected database.");
      }
      await db.dropDatabase();
      const { databases } = await db.db.admin().listDatabases({ nameOnly: true, filter: { name: database } });
      if (databases.length) throw new Error("Android fixture database still exists.");
    } finally {
      await mongoose.disconnect();
    }
  }

  async function post(route, body, token) {
    const response = await fetch("http://" + host + ":" + port + "/api/" + route, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify(body),
      redirect: "error",
    });
    if (!response.ok) throw new Error("Fixture POST " + route + " failed with " + response.status);
    return response.json();
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
    const address = { houseNumber: "1", building: "Test", city: "Delhi", state: "Delhi", pincode: "110001" };
    const credentials = name => ({ email: name + "@example.test", password: randomUUID().replaceAll("-", "") });
    const owner = credentials("owner");
    const requester = credentials("requester");
    const users = await User.create([owner, requester].map((auth, index) => ({
      ...auth, ...address, location, emailVerified: true, phoneVerified: true,
      username: index ? "TestRequester" : "MobileOwner", phone: "+1202555014" + index,
    })));
    const ownerId = users[0].id;
    const ownerToken = (await post("auth/login", owner)).accessToken;
    const requesterToken = (await post("auth/login", requester)).accessToken;
    const listing = (name, index, worth) => post("items", {
      ...address, name, worth, images: [image], phone: users[index].phone,
    }, index ? requesterToken : ownerToken);
    const requested = await listing("Blue Bicycle", 0, 500);
    const offered = await listing("Red Guitar", 1, 500);
    const sockets = () => [...io.sockets.sockets.values()].filter(socket => socket.user.userId === ownerId);
    return {
      owner, requester, close,
      setListingsOffline(value) { listingsOffline = value; },
      dropMessageResponse(timing) {
        messagePosts = 0;
        afterHeaders = timing === "after";
      },
      createListing: () => listing("TestLamp", 0, 125),
      request: () => post("exchanges/request", {
        requestedItemId: requested.item._id, offeredItemId: offered.item._id,
      }, requesterToken),
      async accept() {
        const pending = await Exchange.findOne({ status: "PENDING" }).orFail();
        return post("exchanges/accept", { exchangeId: pending.id }, ownerToken);
      },
      async send(text) {
        const chat = await Chat.findOne({ participants: ownerId }).orFail();
        return post("chats/" + chat.id + "/messages", { text }, requesterToken);
      },
      // Close the transport, not the Socket.IO namespace. The app should retry
      // automatically while the other participant can still post over HTTP.
      disconnect() {
        offline = true;
        for (const socket of sockets()) socket.conn.close();
      },
      reconnect() {
        offline = false;
      },
      async inspect() {
        const [exchanges, chats, messages, listings] = await Promise.all([
          Exchange.find().select("status requestedItemName offeredItemName -_id").lean(),
          Chat.find().select("_id").lean(),
          Message.find().sort({ createdAt: 1, _id: 1 }).lean(),
          Item.find({ owner: ownerId }).sort({ createdAt: -1 }).lean(),
        ]);
        return {
          exchanges, chats: chats.length, messagePosts,
          joined: sockets().some(socket => chats.some(chat => socket.rooms.has("chat:" + chat._id))),
          unread: messages.filter(m => String(m.sender) !== ownerId && !m.seen).length,
          messages: messages.map(({ text, seen, sender }) => ({
            text, seen, sender: String(sender) === ownerId ? "owner" : "requester",
          })),
          listings: listings.map(({ name, worth, images }) => ({ name, worth, images: images.length })),
        };
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { startFixture };
