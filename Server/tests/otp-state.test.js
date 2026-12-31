// Local MongoDB only. Provider calls are intercepted before loading the controller.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const database = "xc_otp_" + randomUUID().replaceAll("-", "");
const deliveries = [];
const delivery = {
  configured: () => true,
  deliver: async (channel, destination, code) => {
    deliveries.push({ channel, destination, code });
  },
};
require.cache[require.resolve("../config/env")] = { loaded: true, exports: {
  NODE_ENV: "production",
  JWT_VERIFICATION_SECRET: randomUUID(),
  JWT_TOKEN_EXPIRY: "10m",
} };
require.cache[require.resolve("../utils/otpDelivery")] = { exports: delivery };
const Challenge = require("../modules/auth/otp.model");
const { requestOTP, consumeOTP, matchesProof } = require("../utils/otp.util");
const users = require("../modules/users/user.controller");
const auth = require("../modules/auth/auth.controller");
const { verifyVerificationToken } = require("../config/jwt");

before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017/" + database, { serverSelectionTimeoutMS: 5000 });
  await Challenge.init();
});
after(async () => {
  const db = mongoose.connection;
  try {
    if (db.host === "127.0.0.1" && db.name === database && db.readyState === 1) {
      await db.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
  }
});

test("only valid single recipients reach delivery", async () => {
  const prior = deliveries.length;
  for (const value of ["x@test.org,y@test.org", "x@test.org\r\n", "Someone <x@test.org>", "x@a", "a..b@test.org"]) {
    await assert.rejects(requestOTP("signup-email", value), { otpStatus: 400 });
  }
  for (const value of ["1234567890", "+12125550123", "98765 43210", "9876543210\n"]) {
    await assert.rejects(requestOTP("signup-phone", value), { otpStatus: 400 });
  }
  assert.equal(deliveries.length, prior);
});

test("equivalent mobile formats share one send, TTL and one successful consumption", async () => {
  const phone = "9876543210";
  const results = await Promise.allSettled(["", "91", "+91"].map(prefix =>
    requestOTP("signup-phone", prefix + phone)));
  assert.deepEqual(results.map(r => r.reason?.otpStatus || 200).sort(), [200, 429, 429]);
  assert.equal(deliveries.length, 1);
  const { channel, destination, code } = deliveries[0];
  assert.equal(channel, "sms");
  assert.equal(destination, "+91" + phone);
  const row = await Challenge.findOne().lean();
  assert.ok(!JSON.stringify(row).includes(phone) && !("code" in row));
  assert.ok(/^[a-f0-9]{64}$/.test(row.digest));
  assert.equal(row.expiresAt - row.resendAt, 240000);
  assert.ok((await Challenge.collection.indexes()).some(i => i.key.expiresAt === 1 && i.expireAfterSeconds === 0));
  const verify = () => consumeOTP("signup-phone", phone, code);
  assert.deepEqual((await Promise.all([verify(), verify()])).sort(), [false, true]);
  assert.equal(await verify(), false);
  await assert.rejects(requestOTP("update-phone", phone, "another"), { otpStatus: 429 });
});

test("purpose, account and five attempts are enforced on shared email state", async () => {
  const email = "user@example.test";
  await requestOTP("update-email", " USER@Example.test ", "one");
  const { channel, destination, code } = deliveries.at(-1);
  assert.equal(channel, "email");
  assert.equal(destination, email);
  await assert.rejects(requestOTP("signup-email", email), { otpStatus: 429 });
  assert.equal(await consumeOTP("signup-email", email, code), false);
  assert.equal(await consumeOTP("update-email", email, code, "two"), false);
  const verify = value => consumeOTP("update-email", email, value, "one");
  await Promise.all(Array.from({ length: 6 }, () => verify("000000")));
  assert.equal(await verify(code), false);
  assert.equal(await Challenge.countDocuments({ remaining: 0 }), 1);
});

test("failed and pending delivery never activate, delayed expiry cleanup is safe", async t => {
  const email = "failed@example.test";
  let captured;
  let pending;
  t.mock.method(delivery, "deliver", async (_, value, code) => {
    captured = code;
    pending = await consumeOTP("signup-email", value, code);
    throw Object.assign(new Error("Provider unavailable"), { otpStatus: 502 });
  });
  await assert.rejects(requestOTP("signup-email", email), { otpStatus: 502 });
  assert.equal(pending, false);
  assert.equal(await consumeOTP("signup-email", email, captured), false);
  await assert.rejects(requestOTP("signup-email", email), { otpStatus: 429 });
  t.mock.restoreAll();
  await Challenge.updateMany({}, { $set: { resendAt: new Date(0) } });
  await requestOTP("signup-email", email);
  await Challenge.updateMany({}, { $set: { expiresAt: new Date(0) } });
  assert.equal(await consumeOTP("signup-email", email, deliveries.at(-1).code), false);
});

test("phone proof survives equivalent signup and profile formatting and checks purpose", async () => {
  const phone = "8987654321";
  await requestOTP("signup-phone", "+91" + phone);
  let token;
  await auth.verifyPhoneOtpHandler(
    { body: { phone, otp: deliveries.at(-1).code } },
    { json(data) { token = data.token; } }, err => { throw err; }
  );
  const proof = verifyVerificationToken(token);
  assert.ok(matchesProof(proof, "phone", "91" + phone));
  assert.ok(!matchesProof({ ...proof, purpose: "signup-email" }, "phone", phone));
});


test("non-string destinations are rejected before signup and profile lookups", async () => {
  for (const [handler, field] of [
    [auth.sendOtpHandler, "phone"], [auth.verifyPhoneOtpHandler, "phone"],
    [auth.sendEmailOtpHandler, "email"], [auth.verifyEmailOtpHandler, "email"],
    [users.sendEmailUpdateOtp, "newEmail"], [users.updateEmail, "newEmail"],
    [users.sendPhoneUpdateOtp, "newPhone"], [users.updatePhone, "newPhone"],
  ]) {
    let status;
    await handler({ body: { [field]: 123, otp: "000000" } }, {
      status(value) { status = value; return this; }, json() {},
    }, err => { throw err; });
    assert.equal(status, 400);
  }
});

test("development mock accepts non-Indian local fixtures without contacting a provider", async t => {
  const env = require("../config/env");
  const before = deliveries.length;
  let captured;
  t.mock.method(console, "log", (_, code) => { captured = code; });
  env.NODE_ENV = "development";
  try {
    const phone = "+12025550199";
    await requestOTP("signup-phone", phone);
    assert.equal(await consumeOTP("signup-phone", phone, captured), true);
    assert.equal(deliveries.length, before);
  } finally {
    env.NODE_ENV = "production";
  }
});
