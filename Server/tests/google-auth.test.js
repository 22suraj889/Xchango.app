const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { OAuth2Client } = require("google-auth-library");

const database = "xc_google_" + randomUUID().replaceAll("-", "");
const uri = "mongodb://127.0.0.1:27017/" + database;
Object.assign(process.env, {
  NODE_ENV: "test", GOOGLE_CLIENT_ID: "test-audience", MONGODB_URI: uri,
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(),
});
const env = require("../config/env");
const User = require("../modules/auth/auth.model");
const { googleAuth } = require("../modules/auth/auth.controller");
const { verifyAccessToken } = require("../config/jwt");

before(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await User.init();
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

function stubGoogle(t, payload) {
  return t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ audience }) => {
    assert.equal(audience, "test-audience");
    return { getPayload: () => ({ aud: audience, email_verified: true, ...payload }) };
  });
}

async function signIn(body = { idToken: "fixture" }) {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; },
  };
  await googleAuth({ body }, res, err => { throw err; });
  return res;
}

test("long Google name fits the schema and returning subject keeps its account", async t => {
  const claims = { sub: "long", name: "Long Name ".repeat(12), email: "first@example.test" };
  stubGoogle(t, claims);
  const first = await signIn();
  assert.equal(first.statusCode, 200);
  const account = await User.findOne({ googleId: claims.sub });
  assert.ok(account.emailVerified);
  assert.match(account.username, /^long_name_[a-z0-9_]+$/);
  assert.ok(account.username.length <= 30);
  assert.equal(verifyAccessToken(first.body.accessToken).userId, account.id);
  assert.ok(first.body.refreshToken && !first.body.user.refreshTokens);
  claims.email = "changed@example.test";
  const again = await signIn();
  assert.equal(again.statusCode, 200);
  assert.equal(String(again.body.user._id), account.id);
  assert.equal(again.body.user.email, account.email);
  assert.equal(await User.countDocuments({ googleId: claims.sub }), 1);
});

test("missing name still creates a user with a bounded username", async t => {
  stubGoogle(t, { sub: "no-name", email: "long".repeat(12) + "@example.test" });
  const result = await signIn();
  assert.equal(result.statusCode, 200);
  assert.ok(result.body.user.username.length <= 30);
});

test("verified email cannot link a password account automatically", async t => {
  const email = "password@example.test";
  const existing = await User.create({
    email, username: "Local", password: randomUUID(), phone: "0000000000",
    houseNumber: "1", building: "A", city: "X", state: "Y", pincode: "000000",
  });
  stubGoogle(t, { sub: "unlinked", email: email.toUpperCase() });
  assert.equal((await signIn()).statusCode, 409);
  const saved = await User.findById(existing.id);
  assert.equal(saved.googleId, null);
  assert.equal(saved.refreshTokens.length, 0);
});

test("missing and non-string tokens stop before Google verification", async t => {
  const verifier = stubGoogle(t, {});
  for (const idToken of [undefined, null, " ", 123, {}, []]) {
    assert.equal((await signIn({ idToken })).statusCode, 400);
  }
  assert.equal(verifier.mock.callCount(), 0);
});

test("missing Google configuration returns 503 without verification", async t => {
  const verifier = stubGoogle(t, {});
  const id = env.GOOGLE_CLIENT_ID;
  try {
    env.GOOGLE_CLIENT_ID = "";
    assert.equal((await signIn()).statusCode, 503);
    assert.equal(verifier.mock.callCount(), 0);
  } finally {
    env.GOOGLE_CLIENT_ID = id;
  }
});

test("invalid Google identity returns 401 with no session", async t => {
  const claims = { email: "unknown@example.test", sub: "   " };
  stubGoogle(t, claims);
  for (const sub of ["   ", 123, null]) {
    claims.sub = sub;
    assert.equal((await signIn()).statusCode, 401);
  }
  assert.equal(await User.countDocuments({ email: claims.email }), 0);
});
