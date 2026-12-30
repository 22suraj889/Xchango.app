// node --test Server/tests/chat-read.test.js (requires local MongoDB)
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const express = require("express");

process.env.JWT_ACCESS_SECRET = randomUUID();
const { generateAccessToken } = require("../config/jwt");
const { Chat, Message } = require("../modules/chats/chat.model");
require("../modules/auth/auth.model");
require("../modules/exchanges/exchange.model");
const routes = require("../modules/chats/chat.routes");
const database = "xc_chat_" + randomUUID().replaceAll("-", "");
const [reader, sender, other] = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
let server, chat;

before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017/" + database, { serverSelectionTimeoutMS: 5000 });
  const app = express();
  app.use(express.json(), routes, require("../middlewares/error.middleware"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  chat = await Chat.create({ participants: [reader, sender] });
});

after(async () => {
  server?.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) {
    await db.dropDatabase();
  }
  await mongoose.disconnect();
});

async function request(path, body, user = reader, status = 200) {
  const token = generateAccessToken({ userId: String(user) });
  const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
    method: body ? "PUT" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, status);
  return response.json();
}

test("read receipts only affect the displayed incoming messages in this chat", async () => {
  const second = await Chat.create({ participants: [reader, other] });
  const [shown, later, mine, unrelated] = await Message.create([
    { chat: chat.id, sender, text: "Displayed" },
    { chat: chat.id, sender, text: "Arrived during acknowledgement" },
    { chat: chat.id, sender: reader, text: "Outgoing" },
    { chat: second.id, sender: other, text: "Other conversation" },
  ]);
  const path = "/" + chat.id + "/seen";
  const body = { messageIds: [shown.id, mine.id, unrelated.id] };
  await request(path, body, other, 404);
  assert.equal(await Message.countDocuments({ seen: true }), 0);
  await request(path, body);
  await request(path, body);
  assert.deepEqual((await Message.find({ seen: true })).map(m => m.id), [shown.id]);
  assert.equal((await request("/unread-count")).unreadCount, 2);
  assert.equal((await request("/")).chats.find(c => c._id === chat.id).unreadCount, 1);
  await request(path, { messageIds: [later.id] });
  assert.equal((await request("/")).chats.find(c => c._id === chat.id).unreadCount, 0);
  assert.equal((await request("/unread-count")).unreadCount, 1);
});

test("invalid receipts cannot clear unread messages, legacy requests still work", async () => {
  const incoming = await Message.create({ chat: chat.id, sender, text: "New" });
  const path = "/" + chat.id + "/seen";
  for (const messageIds of [[], ["invalid"], null, [incoming.id, {}], Array(101).fill(incoming.id)]) {
    await request(path, { messageIds }, reader, 400);
  }
  assert.equal((await Message.findById(incoming.id)).seen, false);
  await request(path, {});
  assert.equal((await Message.findById(incoming.id)).seen, true);
});

test("messages sharing a timestamp have stable page boundaries", async () => {
  const createdAt = new Date(Date.now() + 10000);
  const batch = await Message.create(Array.from({ length: 4 }, (_, i) => ({
    chat: chat.id, sender, text: String(i), createdAt,
  })));
  const path = "/" + chat.id + "/messages?limit=2&page=";
  const pages = await Promise.all([request(path + 1), request(path + 2)]);
  assert.deepEqual(pages.flatMap(p => p.messages.map(m => m._id)), batch.map(m => m.id).sort().reverse());
});
