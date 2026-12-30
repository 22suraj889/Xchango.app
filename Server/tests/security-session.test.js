// node --test Server/tests/security-session.test.js (local MongoDB only)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const express = require("express");

const database = "xc_session_" + randomUUID().replaceAll("-", "");
const uri = "mongodb://127.0.0.1:27017/" + database;
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGODB_URI: uri,
  JWT_ACCESS_SECRET: randomUUID(),
  JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(),
});
const User = require("../modules/auth/auth.model");
const { login, refreshTokenHandler, logout } = require("../modules/auth/auth.controller");
const { hashToken } = require("../utils/token.util");

test("MongoDB rotates only once, logs out one device, and permits fresh login", async t => {
  let server;
  t.after(async () => {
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

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const credentials = { email: "session@example.test", password: randomUUID() };
  const user = await User.create({
    ...credentials, username: "Sessions", phone: "+12025550140",
    houseNumber: "1", building: "Test", city: "Delhi", state: "Delhi", pincode: "110001",
  });
  const app = express();
  app.use(express.json());
  app.post("/login", login);
  app.post("/refresh", refreshTokenHandler);
  app.post("/logout", logout);
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));

  async function post(path, body, expected = 200) {
    const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (expected) assert.equal(response.status, expected);
    const data = await response.json();
    return { status: response.status, refreshToken: data.refreshToken };
  }
  async function checkSessions(...sessions) {
    const { refreshTokens } = await User.findById(user.id);
    assert.equal(refreshTokens.length, sessions.length);
    for (const session of sessions) {
      assert.ok(refreshTokens.includes(hashToken(session.refreshToken)));
    }
  }
  const refresh = ({ refreshToken }, expected) => post("/refresh", { refreshToken }, expected);

  const [first, second] = await Promise.all([post("/login", credentials), post("/login", credentials)]);
  assert.ok(first.refreshToken !== second.refreshToken);
  await checkSessions(first, second);
  const results = await Promise.all([refresh(first, null), refresh(first, null)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  const winner = results.find(r => r.status === 200);
  await refresh(first, 401);
  await checkSessions(winner, second);

  await post("/logout", { refreshToken: second.refreshToken });
  await refresh(second, 401);
  await checkSessions(winner);
  const surviving = await refresh(winner);
  const fresh = await post("/login", credentials);
  await refresh(second, 401);
  await checkSessions(surviving, await refresh(fresh));
});
