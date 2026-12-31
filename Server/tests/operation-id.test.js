// Uses only a disposable loopback database and local geocoding stub.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const express = require("express");

const database = "xc_operation_" + randomUUID().replaceAll("-", "");
process.env.JWT_ACCESS_SECRET = randomUUID();
const { generateAccessToken } = require("../config/jwt");
require("../utils/geo.util").geocodeAddress = async () => null;
const User = require("../modules/auth/auth.model");
const Item = require("../modules/items/item.model");
const { Chat, Message } = require("../modules/chats/chat.model");
const events = [];
let server, users, path;

before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017/" + database, { serverSelectionTimeoutMS: 5000 });
  const app = express();
  app.set("io", { to: () => ({ emit: (name, body) => events.push(JSON.parse(JSON.stringify(body))) }) });
  app.use(express.json());
  app.use("/items", require("../modules/items/item.routes"));
  app.use("/chats", require("../modules/chats/chat.routes"));
  app.use(require("../middlewares/error.middleware"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  users = await User.create(["first", "second", "other"].map(username => ({
    username, email: username + "@example.test", googleId: randomUUID(),
  })));
  const chat = await Chat.create({ participants: [users[0].id, users[1].id] });
  path = "/chats/" + chat.id + "/messages";
});

after(async () => {
  server?.close();
  const db = mongoose.connection;
  if (db.host === "127.0.0.1" && db.name === database && db.readyState === 1) await db.dropDatabase();
  await mongoose.disconnect();
});

async function request(index, route, body, status = body ? 201 : 200) {
  const token = generateAccessToken({ userId: users[index].id });
  const response = await fetch("http://127.0.0.1:" + server.address().port + route, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, route);
  assert.doesNotMatch(JSON.stringify(data), /operationHash/);
  return data;
}

const listing = { name: "Desk", city: "Delhi", state: "Delhi", pincode: "110001", phone: "test", images: ["test"] };

test("one listing per owner and operation, with private reconciliation and conflict detection", async () => {
  const body = { ...listing, operationId: randomUUID() };
  const rows = await Promise.all(Array.from({ length: 5 }, () => request(0, "/items", body)));
  assert.equal(await Item.countDocuments(), 1);
  const id = rows[0].item._id;
  assert.ok(rows.every(row => row.item._id === id));
  assert.equal((await request(0, "/items/mine")).items[0].operationId, body.operationId);
  assert.doesNotMatch(JSON.stringify(await request(1, "/items/" + id)), /operationId/);
  assert.doesNotMatch(JSON.stringify(await request(1, "/items")), /operationId/);
  await Item.updateOne({ _id: id }, { name: "Renamed" });
  assert.equal((await request(0, "/items", body)).item.name, "Renamed");
  await request(0, "/items", { ...body, worth: 3 }, 409);
  await request(1, "/items", body);
  await request(0, "/items", { ...body, operationId: randomUUID() });
  assert.equal(await Item.countDocuments(), 3);
});

test("one message and event, author-only reconciliation, membership and chat binding", async () => {
  const body = { text: "Hello", operationId: randomUUID() };
  const rows = await Promise.all(Array.from({ length: 5 }, () => request(0, path, body)));
  assert.equal(await Message.countDocuments(), 1);
  assert.equal(events.length, 1);
  assert.doesNotMatch(JSON.stringify(events), /operationId/);
  assert.ok(rows.every(row => row.message._id === rows[0].message._id));
  assert.equal((await request(0, path)).messages[0].operationId, body.operationId);
  assert.doesNotMatch(JSON.stringify(await request(1, path)), /operationId/);
  await request(2, path, body, 404);
  await request(0, path, { ...body, text: "Changed" }, 409);
  const another = await Chat.create({ participants: [users[0].id, users[2].id] });
  await request(0, "/chats/" + another.id + "/messages", body, 409);
  await request(1, path, body);
  await request(0, path, { ...body, operationId: randomUUID() });
  assert.equal(await Message.countDocuments(), 3);
  assert.equal(events.length, 3);
});

test("legacy submissions remain independent and malformed IDs are rejected", async () => {
  for (const [route, body, model] of [["/items", listing, Item], [path, { text: "Legacy" }, Message]]) {
    const count = await model.countDocuments();
    await request(0, route, body);
    await request(0, route, body);
    for (const operationId of [null, "", "invalid", [randomUUID()]]) {
      await request(0, route, { ...body, operationId }, 400);
    }
    assert.equal(await model.countDocuments(), count + 2);
  }
});
