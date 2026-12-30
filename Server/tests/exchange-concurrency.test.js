// Run from Server with node --test tests/exchange-concurrency.test.js.
// Requires standalone MongoDB on localhost. Never use the application's database.
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const express = require("express");
const mongoose = require("mongoose");

const database = "xc_test_" + randomUUID().replaceAll("-", "");
process.env.JWT_ACCESS_SECRET = randomUUID();
const { generateAccessToken } = require("../config/jwt");
const User = require("../modules/auth/auth.model");
const Item = require("../modules/items/item.model");
const Exchange = require("../modules/exchanges/exchange.model");
const Notification = require("../modules/notifications/notification.model");
const { Chat } = require("../modules/chats/chat.model");
const routes = require("../modules/exchanges/exchange.routes");

let server, url, tokens, items;
before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017/" + database, {
    serverSelectionTimeoutMS: 5000,
  });
  const app = express();
  app.use(express.json(), routes, require("../middlewares/error.middleware"));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  url = "http://127.0.0.1:" + server.address().port;
  const users = await User.create(["alpha", "beta", "gamma"].map(username => ({
    username, email: username + "@example.test", googleId: randomUUID(),
  })));
  tokens = users.map(user => generateAccessToken({ userId: user.id }));
  items = await Item.create([0, 1, 2, 1].map((owner, n) => ({
    owner: users[owner]._id, name: "Item " + n, images: ["test"],
    city: "Delhi", state: "Delhi", pincode: "110001", phone: "test",
  })));
});

after(async () => {
  server?.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) {
    await db.dropDatabase();
  }
  await mongoose.disconnect();
});

beforeEach(async () => {
  await Exchange.deleteMany({});
  await Notification.deleteMany({});
  await Item.updateMany({}, { $set: { status: "AVAILABLE" }, $unset: { pendingExchange: 1 } });
});

async function post(user, action, body) {
  const response = await fetch(url + "/" + action, {
    method: "POST",
    headers: { Authorization: "Bearer " + tokens[user], "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

const offer = (user, requested, offered) => post(user, "request", {
  requestedItemId: items[requested].id, offeredItemId: items[offered].id,
});

for (const [scenario, rival] of [
  ["identical requests", [0, 1, 0]],
  ["shared requested item", [2, 1, 2]],
  ["shared offered item", [0, 3, 0]],
  ["reversed pair", [1, 0, 1]],
]) {
  test(scenario + " reserve exactly one pair", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      i % 2 ? offer(...rival) : offer(0, 1, 0)));
    assert.equal(results.filter(r => r.status === 201).length, 1);
    assert.ok(results.every(r => [201, 400, 409].includes(r.status)));
    const pending = await Exchange.find({ status: "PENDING" });
    assert.equal(pending.length, 1);
    const [winner] = pending;
    const reserved = await Item.find({ status: "PENDING" });
    assert.deepEqual(reserved.map(i => i.id).sort(),
      [String(winner.requestedItem), String(winner.offeredItem)].sort());
    assert.equal(await Item.countDocuments({ status: "AVAILABLE" }), 2);
    const alerts = await Notification.find({ type: "EXCHANGE_REQUEST" });
    assert.equal(alerts.length, 1);
    assert.equal(String(alerts[0].data.exchangeId), winner.id);
  });
}

test("permissions, cancellation, retry and concurrent acceptance", async () => {
  assert.equal((await offer(0, 0, 0)).status, 400);
  assert.equal((await offer(2, 1, 0)).status, 403);
  const first = await offer(0, 1, 0);
  const ref = { exchangeId: first.body.exchange._id };
  assert.equal((await post(0, "accept", ref)).status, 403);
  assert.equal((await post(2, "delete", ref)).status, 403);
  assert.equal((await post(0, "delete", ref)).status, 200);
  assert.equal(await Item.countDocuments({ status: "AVAILABLE" }), 4);
  const retry = await offer(0, 1, 0);
  assert.equal(retry.status, 201);
  const exchangeId = retry.body.exchange._id;
  const results = await Promise.all([1, 1, 1].map(u => post(u, "accept", { exchangeId })));
  assert.equal(results.filter(r => r.status === 200).length, 1);
  assert.equal(await Chat.countDocuments({ exchange: exchangeId }), 1);
  assert.equal(await Item.countDocuments({ status: "EXCHANGED" }), 2);
  assert.equal((await offer(0, 1, 0)).status, 400);
});

test("a failed exchange insert frees both items for retry", async t => {
  const insert = t.mock.method(Exchange.collection, "insertOne", async () => {
    throw new Error("Simulated insert failure");
  });
  const failed = await offer(0, 1, 0);
  insert.mock.restore();
  assert.equal(failed.status, 500);
  assert.equal(await Item.countDocuments({ status: "AVAILABLE" }), 4);
  assert.equal(await Item.countDocuments({ pendingExchange: { $exists: true } }), 0);
  assert.equal(await Notification.countDocuments(), 0);
  assert.equal((await offer(0, 1, 0)).status, 201);
});

test("legacy pending items without reservation IDs can still be released", async () => {
  const exchange = await Exchange.create({
    requester: items[0].owner, owner: items[1].owner,
    requestedItem: items[1]._id, offeredItem: items[0]._id,
  });
  await Item.updateMany({ _id: { $in: [items[0]._id, items[1]._id] } }, { status: "PENDING" });
  assert.equal((await post(1, "delete", { exchangeId: exchange.id })).status, 200);
  assert.equal(await Item.countDocuments({ status: "AVAILABLE" }), 4);
});
