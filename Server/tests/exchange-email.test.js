const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const mongoose = require("mongoose");
const axios = require("axios");
const env = require("../config/env");
const Exchange = require("../modules/exchanges/exchange.model");
const Item = require("../modules/items/item.model");
const User = require("../modules/auth/auth.model");
const { Chat } = require("../modules/chats/chat.model");
const { acceptRequest, deleteRequest } = require("../modules/exchanges/exchange.controller");

const database = "xc_mail_" + randomUUID().replaceAll("-", "");
let owner, requester, exchange, requests, receipts, failure;
before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017/" + database, { serverSelectionTimeoutMS: 5000 });
  [owner, requester] = await User.create(["owner", "requester"].map(username => ({
    username, email: username + "@example.test", emailVerified: true, googleId: randomUUID(),
  })));
  axios.post = async (url, body, options) => {
    requests.push({ url, body, options });
    // A provider may accept the email before the first response is lost.
    if (!failure?.response) receipts.add(options.headers["Idempotency-Key"]);
    if (failure) throw failure;
    return { status: 200, data: { id: "receipt" } };
  };
});

after(async () => {
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) await db.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  requests = [];
  receipts = new Set();
  failure = null;
  Object.assign(env, { NODE_ENV: "production", RESEND_API_KEY: "fake", OTP_EMAIL_FROM: "test@example.test", MSG91_AUTH_KEY: "" });
  await User.updateOne({ _id: requester.id }, { emailVerified: true, email: requester.email });
  const [requested, offered] = await Item.create([owner, requester].map((user, i) => ({
    owner: user.id, name: i ? "Red guitar" : "Blue bike", images: ["test"], status: "PENDING",
    city: "Delhi", state: "Delhi", pincode: "110001", phone: "private",
  })));
  exchange = await Exchange.create({
    requester: requester.id, owner: owner.id, requestedItem: requested.id, offeredItem: offered.id,
  });
});

async function submit(handler = acceptRequest, user = owner) {
  const result = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await handler({ body: { exchangeId: exchange.id }, user: { userId: user.id } }, result, err => { throw err; });
  return result;
}

async function delivery() {
  return (await Exchange.findById(exchange.id).select("+acceptanceEmail").lean()).acceptanceEmail;
}

async function waitForState(state) {
  for (let i = 0; i < 100; i++) {
    const job = await delivery();
    if (job?.state === state) return job;
    await delay(20);
  }
  assert.fail("Expected delivery state " + state);
}

test("only the winning acceptance sends a single requester email, including after replay", async () => {
  assert.equal((await submit(acceptRequest, requester)).code, 403);
  assert.equal(await delivery(), undefined);
  const outcomes = await Promise.all([submit(), submit(), submit()]);
  assert.deepEqual(outcomes.map(r => r.code).sort(), [200, 400, 400]);
  assert.equal((await submit()).code, 400);
  await waitForState("sent");
  assert.equal(requests.length, 1);
  const { url, body, options } = requests[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.deepEqual(body.to, [requester.email]);
  assert.equal(body.cc, undefined);
  assert.equal(body.bcc, undefined);
  assert.match(body.text, /Red guitar/);
  assert.match(body.text, /Blue bike/);
  assert.doesNotMatch(body.text, /private|owner@example/);
  assert.ok(options.headers["Idempotency-Key"].includes(exchange.id));
  assert.ok(!JSON.stringify(outcomes).includes("acceptanceEmail"));
  assert.ok(!("acceptanceEmail" in await Exchange.findById(exchange.id).lean()));
});

test("a timeout leaves acceptance intact and competing retries reuse the same provider key", async () => {
  failure = new Error("timeout");
  const response = await submit();
  assert.equal(response.code, 200);
  const retry = await waitForState("retry");
  assert.ok(retry.nextAt > new Date());
  assert.equal(await Chat.countDocuments({ exchange: exchange.id }), 1);
  assert.equal(await Item.countDocuments({ _id: { $in: [exchange.offeredItem, exchange.requestedItem] } }), 0);
  failure = null;
  await Exchange.updateOne({ _id: exchange.id }, { "acceptanceEmail.nextAt": new Date(0) }, { timestamps: false });
  const { deliverNext } = require("../modules/exchanges/acceptanceEmail");
  await Promise.all([deliverNext(), deliverNext()]);
  await waitForState("sent");
  assert.equal(requests.length, 2);
  assert.equal(receipts.size, 1);
  assert.deepEqual(requests[1], requests[0]);
  assert.equal((await Exchange.findById(exchange.id)).updatedAt.getTime(), response.body.exchange.updatedAt.getTime());
});

test("rejection never queues a message", async () => {
  assert.equal((await submit(deleteRequest)).code, 200);
  assert.equal((await submit()).code, 400);
  assert.equal(await delivery(), undefined);
  assert.equal(requests.length, 0);
});

test("unverified requesters receive no email", async () => {
  await User.updateOne({ _id: requester.id }, { emailVerified: false });
  assert.equal((await submit()).code, 200);
  await waitForState("skipped");
  assert.equal(requests.length, 0);
});

test("invalid stored recipients cannot add another address", async () => {
  await User.updateOne({ _id: requester.id }, { email: "first@example.test,other@example.test" });
  assert.equal((await submit()).code, 200);
  await waitForState("skipped");
  assert.equal(requests.length, 0);
});

test("development never sends even with configured keys", async () => {
  env.NODE_ENV = "development";
  assert.equal((await submit()).code, 200);
  assert.equal(await delivery(), undefined);
  assert.equal(requests.length, 0);
});

test("missing sender configuration keeps exchange acceptance available", async () => {
  env.OTP_EMAIL_FROM = "";
  assert.equal((await submit()).code, 200);
  assert.equal(await delivery(), undefined);
  assert.equal(requests.length, 0);
});

test("permanent provider rejection stops delivery without undoing acceptance", async () => {
  failure = { response: { status: 422 } };
  assert.equal((await submit()).code, 200);
  const job = await waitForState("failed");
  assert.equal(job.nextAt, undefined);
  assert.equal(requests.length, 1);
  assert.equal(receipts.size, 0);
  assert.equal(await Chat.countDocuments({ exchange: exchange.id }), 1);
});

test("a stale job cannot retry beyond the delivery window", async () => {
  failure = { response: { status: 503 } };
  assert.equal((await submit()).code, 200);
  await waitForState("retry");
  const { deliverNext } = require("../modules/exchanges/acceptanceEmail");
  await Exchange.updateOne({ _id: exchange.id }, {
    "acceptanceEmail.nextAt": new Date(0), "acceptanceEmail.expiresAt": new Date(0),
  });
  await deliverNext();
  assert.equal((await delivery()).state, "failed");
  assert.equal(requests.length, 1);
});

test("rate limits stop after five attempts and a worker cannot repeat a failed job", async () => {
  failure = { response: { status: 429 } };
  assert.equal((await submit()).code, 200);
  await waitForState("retry");
  const { deliverNext } = require("../modules/exchanges/acceptanceEmail");
  for (let attempt = 2; attempt <= 5; attempt++) {
    await Exchange.updateOne({ _id: exchange.id }, { "acceptanceEmail.nextAt": new Date(0) });
    await deliverNext();
    assert.equal(requests.length, attempt);
  }
  assert.equal((await delivery()).state, "failed");
  assert.equal(await deliverNext(), false);
});
