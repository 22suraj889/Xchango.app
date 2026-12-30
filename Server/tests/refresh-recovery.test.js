// Local MongoDB only. No live account or credentials.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const database = "xc_receipt_" + randomUUID().replaceAll("-", "");
const uri = "mongodb://127.0.0.1:27017/" + database;
Object.assign(process.env, {
  NODE_ENV: "test", MONGODB_URI: uri, ALLOWED_ORIGINS: "http://localhost:8081",
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(),
});
const app = require("../app");
const User = require("../modules/auth/auth.model");
const { hashToken } = require("../utils/token.util");
const { verifyAccessToken } = require("../config/jwt");
let server;
before(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
});
after(async () => {
  server?.close();
  const db = mongoose.connection;
  try {
    if (db.host === "127.0.0.1" && db.name === database && db.readyState === 1) {
      await db.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
  }
});

async function post(action, body, id, headers = {}) {
  const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/auth/" + action, {
    method: "POST", body: JSON.stringify(body), headers: {
      "Content-Type": "application/json", ...(id && { "X-Refresh-Request-Id": id }), ...headers,
    },
  });
  return { status: response.status, data: await response.json() };
}
async function setup(username) {
  const credentials = { email: username + "@example.test", password: randomUUID() };
  const user = await User.create({
    username, ...credentials, phone: "0000000000", houseNumber: "1", building: "Test",
    city: "Delhi", state: "Delhi", pincode: "110001",
  });
  const login = async () => {
    const result = await post("login", credentials);
    assert.equal(result.status, 200);
    return result.data.refreshToken;
  };
  return { user, login };
}
const refresh = (refreshToken, id) => post("refresh", { refreshToken }, id);
const logout = (refreshToken, id) => post("logout", { refreshToken }, id);

test("concurrent matching retries recover one active replacement and never expose receipts", async () => {
  const { user, login } = await setup("Retries");
  const original = await login();
  const id = randomUUID();
  const results = await Promise.all([refresh(original, id), refresh(original, id)]);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  const next = results[0].data.refreshToken;
  assert.ok(next !== original && results[1].data.refreshToken === next);
  assert.equal(verifyAccessToken(results[1].data.accessToken).userId, user.id);
  assert.equal((await refresh(original, randomUUID())).status, 401);
  assert.equal((await refresh(original)).status, 401);
  const row = await User.findById(user.id).select("+refreshReceipts");
  assert.equal(row.refreshTokens.length, 1);
  assert.ok(row.refreshTokens.includes(hashToken(next)));
  assert.equal(row.refreshReceipts.length, 1);
  const stored = JSON.stringify(row.refreshReceipts);
  for (const value of [original, id, next]) assert.ok(!stored.includes(value));
  assert.ok(!row.toJSON().refreshReceipts);
  assert.ok(!(await User.findById(user.id).lean()).refreshReceipts);
  assert.equal((await refresh(next, randomUUID())).status, 200);
  assert.equal((await refresh(original, id)).status, 401);
});

test("old-token logout revokes only its matching successor, including when raced", async () => {
  const { user, login } = await setup("Logout");
  const other = await login();
  const original = await login();
  const id = randomUUID();
  const next = (await refresh(original, id)).data.refreshToken;
  await logout(original, randomUUID());
  assert.equal((await refresh(original, id)).status, 200);
  await logout(original, id);
  assert.equal((await refresh(original, id)).status, 401);
  assert.equal((await refresh(next, randomUUID())).status, 401);
  const racing = await login();
  const key = randomUUID();
  await Promise.all([refresh(racing, key), logout(racing, key)]);
  assert.equal((await refresh(racing, key)).status, 401);
  const row = await User.findById(user.id);
  assert.equal(row.refreshTokens.length, 1);
  assert.ok(row.refreshTokens.includes(hashToken(other)));
});

test("expired receipt fails, active session survives, history is bounded", async () => {
  const { user, login } = await setup("Expiry");
  const original = await login();
  const id = randomUUID();
  let current = (await refresh(original, id)).data.refreshToken;
  const row = await User.findById(user.id).select("+refreshReceipts");
  const remaining = row.refreshReceipts[0].expiresAt.getTime() - Date.now();
  assert.ok(remaining > 290000 && remaining <= 300000);
  await User.updateOne({ _id: user.id }, { $set: { "refreshReceipts.0.expiresAt": new Date(0) } });
  assert.equal((await refresh(original, id)).status, 401);
  for (let i = 0; i < 22; i++) {
    const rotated = await refresh(current, randomUUID());
    assert.equal(rotated.status, 200);
    current = rotated.data.refreshToken;
  }
  assert.equal((await User.findById(user.id).select("+refreshReceipts")).refreshReceipts.length, 20);
});

test("invalid native IDs cannot mutate sessions, web requests never opt in", async () => {
  const { user, login } = await setup("Boundaries");
  const original = await login();
  for (const invalid of ["invalid", "00000000-0000-1000-8000-000000000000"]) {
    assert.equal((await refresh(original, invalid)).status, 400);
    assert.equal((await logout(original, invalid)).status, 400);
  }
  const web = {
    origin: "http://localhost:8081", "X-Xchango-Client": "web",
    cookie: "xc_refresh=" + original,
  };
  const id = randomUUID();
  const first = await post("refresh", {}, id, web);
  assert.equal(first.status, 200);
  assert.ok(!first.data.refreshToken && !first.data.accessToken);
  assert.equal((await post("refresh", {}, id, web)).status, 401);
  assert.equal((await refresh(original, id)).status, 401);
  const row = await User.findById(user.id).select("+refreshReceipts");
  assert.equal(row.refreshReceipts?.length || 0, 0);
});
