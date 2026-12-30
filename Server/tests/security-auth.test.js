const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");

// Isolated process fixtures. Never load .env, connect to Mongo or call providers.
const secret = () => randomBytes(32).toString("hex");
const env = {
  NODE_ENV: "development", GOOGLE_CLIENT_ID: "fixture",
  JWT_ACCESS_SECRET: secret(), JWT_REFRESH_SECRET: secret(),
  JWT_VERIFICATION_SECRET: secret(), JWT_ACCESS_EXPIRY: "15m",
  JWT_REFRESH_EXPIRY: "30d", JWT_TOKEN_EXPIRY: "10m",
};
require.cache[require.resolve("../config/env")] = { loaded: true, exports: env };
require.cache[require.resolve("../utils/geo.util")] = { exports: {
  buildFullAddress: () => "fixture",
  geocodeAddress: async () => ({ type: "Point", coordinates: [0, 0] }),
} };
const User = require("../modules/auth/auth.model");
const auth = require("../modules/auth/auth.controller");
const users = require("../modules/users/user.controller");
const otp = require("../utils/otp.util");
const { hashToken } = require("../utils/token.util");

async function call(handler, body, userId = "one") {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; },
  };
  await handler({ body, user: { userId } }, res, err => { throw err; });
  return res;
}

test("two logins, one rotation winner, replay rejection and targeted logout", async t => {
  const user = new User({ email: "test@example.org" });
  user.isNew = false;
  const sessions = [];
  t.mock.method(User, "findOne", async () => user);
  t.mock.method(User, "findById", async () => user);
  t.mock.method(user, "comparePassword", async () => true);
  t.mock.method(User, "updateOne", async (filter, update) => {
    assert.equal(String(filter._id), String(user._id));
    if (update.$push) {
      assert.equal(update.$push.refreshTokens.$slice, -5);
      sessions.push(...update.$push.refreshTokens.$each);
    } else if (update.$pull) {
      const index = sessions.indexOf(update.$pull.refreshTokens);
      if (index >= 0) sessions.splice(index, 1);
    } else {
      const index = sessions.indexOf(filter.refreshTokens);
      if (index < 0) return { modifiedCount: 0 };
      sessions[index] = update.$set["refreshTokens.$"];
    }
    return { modifiedCount: 1, matchedCount: 1 };
  });
  const login = async () => (await call(auth.login, { email: user.email, password: secret() })).body;
  const a = await login();
  const b = await login();
  assert.ok(a.refreshToken !== b.refreshToken && a.accessToken !== b.accessToken);
  assert.ok(hashToken(a.refreshToken) !== hashToken(b.refreshToken));
  const refresh = () => call(auth.refreshTokenHandler, a);
  const attempts = await Promise.all([refresh(), refresh()]);
  assert.deepEqual(attempts.map(r => r.statusCode).sort(), [200, 401]);
  const rotated = attempts.find(r => r.statusCode === 200).body;
  assert.equal((await refresh()).statusCode, 401);
  assert.equal((await call(auth.logout, b)).statusCode, 200);
  assert.equal(sessions.length, 1);
  assert.ok(sessions.includes(hashToken(rotated.refreshToken)));
  assert.equal((await call(auth.refreshTokenHandler, b)).statusCode, 401);
  assert.equal((await call(auth.refreshTokenHandler, rotated)).statusCode, 200);
});

test("development OTPs expire, allow five attempts, bind purpose and actor, and clear on success", t => {
  const code = otp.generateOTP();
  assert.ok(/^\d{6}$/.test(code));
  const key = ["update-phone", "0000000000"];
  otp.storeOTP(...key, code, "one");
  assert.equal(otp.verifyOTP(...key, code, "two"), false);
  assert.equal(otp.verifyOTP("signup-phone", key[1], code, "one"), false);
  assert.equal(otp.verifyOTP(...key, code, "one"), true);
  assert.equal(otp.verifyOTP(...key, code, "one"), false);
  otp.storeOTP(...key, code, "one");
  for (let i = 0; i < 5; i++) assert.equal(otp.verifyOTP(...key, "000000", "one"), false);
  assert.equal(otp.verifyOTP(...key, code, "one"), false);
  otp.storeOTP(...key, code, "one");
  const later = Date.now() + 300001;
  t.mock.method(Date, "now", () => later);
  assert.equal(otp.verifyOTP(...key, code, "one"), false);
});

test("production refuses mock delivery, verification and signup without logging", async t => {
  const log = t.mock.method(console, "log", () => {});
  const code = otp.generateOTP();
  otp.storeOTP("signup-phone", "fixture", code);
  env.NODE_ENV = "production";
  try {
    for (const handler of [auth.sendOtpHandler, auth.sendEmailOtpHandler,
      auth.verifyPhoneOtpHandler, auth.verifyEmailOtpHandler, auth.signup,
      users.sendEmailUpdateOtp, users.updateEmail, users.sendPhoneUpdateOtp, users.updatePhone]) {
      assert.equal((await call(handler, {})).statusCode, 503);
    }
    await otp.sendOTP("fixture", code);
    await otp.sendEmailOTP("fixture", code);
    assert.equal(otp.verifyOTP("signup-phone", "fixture", code), false);
    assert.equal(log.mock.callCount(), 0);
  } finally {
    env.NODE_ENV = "development";
  }
});

test("signup requires both distinct, matching and unexpired proofs", async t => {
  const { generateVerificationToken } = require("../config/jwt");
  const phone = "+919876543210";
  const email = "pilot@example.test";
  const payload = {
    phone, email, username: "Pilot", password: secret(), houseNumber: "1",
    building: "B", city: "Pune", state: "MH", pincode: "411001",
    phoneVerificationToken: generateVerificationToken({ phone, purpose: "signup-phone" }),
    emailVerificationToken: generateVerificationToken({ email, purpose: "signup-email" }),
  };
  const find = t.mock.method(User, "findOne", () => assert.fail("unexpected account lookup"));
  for (const changes of [
    { phoneVerificationToken: "" },
    { email: "different@example.test" },
    { phone: "+918765432109" },
    { emailVerificationToken: payload.phoneVerificationToken },
    { phoneVerificationToken: generateVerificationToken({ phone, purpose: "update-phone" }) },
  ]) {
    assert.equal((await call(auth.signup, { ...payload, ...changes })).statusCode, 400);
  }
  const later = Date.now() + 11 * 60 * 1000;
  t.mock.method(Date, "now", () => later);
  assert.equal((await call(auth.signup, payload)).statusCode, 400);
  assert.equal(find.mock.callCount(), 0);
});

test("development signup accepts matching proofs and stores only the digest", async t => {
  const email = "test@example.org";
  const phone = "0000000000";
  const code = otp.generateOTP();
  otp.storeOTP("signup-email", email, code);
  otp.storeOTP("signup-phone", phone, code);
  const emailProof = await call(auth.verifyEmailOtpHandler, { email, otp: code });
  const phoneProof = await call(auth.verifyPhoneOtpHandler, { phone, otp: code });
  t.mock.method(User, "findOne", async () => null);
  let saved;
  t.mock.method(User.prototype, "save", async function () { saved = this; });
  const result = await call(auth.signup, {
    email, phone, username: "fixture", password: secret(),
    emailVerificationToken: emailProof.body.token, phoneVerificationToken: phoneProof.body.token,
    houseNumber: "1", building: "A", city: "X", state: "Y", pincode: "000000",
  });
  assert.equal(result.statusCode, 201);
  assert.ok(saved.refreshTokens[0] === hashToken(result.body.refreshToken));
  assert.ok(!result.body.user.password && !result.body.user.refreshTokens);
});

test("Google requires verified email, correct audience and matching subject before account access", async t => {
  const payload = { sub: "subject", email: "test@example.org", aud: "fixture", email_verified: false };
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ audience }) => {
    assert.equal(audience, "fixture");
    return { getPayload: () => payload };
  });
  const google = () => call(auth.googleAuth, { idToken: "fixture" });
  assert.equal((await google()).statusCode, 401);
  payload.email_verified = true;
  payload.aud = "other";
  assert.equal((await google()).statusCode, 401);
  payload.aud = "fixture";
  const account = new User({ email: payload.email, googleId: "other" });
  account.isNew = false;
  t.mock.method(User, "findOne", async filter => filter.googleId === account.googleId ? account : null);
  t.mock.method(User, "exists", async () => true);
  t.mock.method(User, "updateOne", async () => ({ matchedCount: 1 }));
  assert.equal((await google()).statusCode, 409);
  account.googleId = payload.sub;
  assert.equal((await google()).statusCode, 200);
});
