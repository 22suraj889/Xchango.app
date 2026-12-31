// Exercise the production cookie policy with a disposable loopback MongoDB.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const database = "xc_web_" + randomUUID().replaceAll("-", "");
const uri = "mongodb://127.0.0.1:27017/" + database;
const origin = "https://app.example.test";
const web = { origin, "X-Xchango-Client": "web" };
const credentials = { email: "session@example.test", password: randomUUID() };
Object.assign(process.env, {
  NODE_ENV: "production", MONGODB_URI: uri, ALLOWED_ORIGINS: origin,
  DISTANCE_MATRIX_GEOCODING_URL: "",
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(),
});
const app = require("../app");
const User = require("../modules/auth/auth.model");
const { initChatSocket, socketOptions } = require("../modules/chats/chat.socket");
let server, user;

before(async () => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  user = await User.create({
    ...credentials, username: "WebUser", phone: "0000000000", houseNumber: "1",
    building: "Test", city: "Delhi", state: "Delhi", pincode: "110001",
  });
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

async function request(path, headers, body) {
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
    method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const cookies = res.headers.getSetCookie();
  return {
    status: res.status, headers: res.headers, body: await res.json(), cookies,
    cookie: cookies.map(value => value.split(";")[0]).join("; "),
  };
}

function checkWeb(result) {
  assert.equal(result.status, 200);
  assert.ok(!result.body.accessToken && !result.body.refreshToken && !result.body.user?.refreshTokens);
  assert.equal(result.cookies.length, 2);
  for (const [name, path] of [["__Host-xc_access", "/"], ["__Secure-xc_refresh", "/api/auth"]]) {
    const cookie = result.cookies.find(value => value.startsWith(name + "="));
    assert.ok(cookie);
    const attrs = cookie.split("; ").slice(1);
    for (const attr of ["HttpOnly", "Secure", "SameSite=Strict", "Path=" + path]) assert.ok(attrs.includes(attr));
    assert.ok(!attrs.some(attr => /^(Domain|Max-Age|Expires)=/i.test(attr)));
  }
}

test("browser mutations require marker and trusted origin", async () => {
  for (const headers of [{ origin }, { ...web, origin: "https://other.example.test" }, { "X-Xchango-Client": "web" }]) {
    for (const action of ["login", "refresh", "logout"]) {
      const result = await request("auth/" + action, headers, credentials);
      assert.equal(result.status, 403);
      assert.equal(result.cookies.length, 0);
    }
  }
});

test("web credentials remain in cookies, native tokens stay independent, stale refresh cannot clear the winner", async () => {
  const login = await request("auth/login", web, credentials);
  checkWeb(login);
  assert.equal(login.headers.get("access-control-allow-credentials"), "true");
  assert.equal(login.headers.get("access-control-allow-origin"), origin);
  const session = { ...web, cookie: login.cookie };
  assert.equal((await request("users/me", session)).status, 200);
  assert.equal((await request("users/me", { "X-Xchango-Client": "web", cookie: login.cookie })).status, 200);
  assert.equal((await request("users/me", { cookie: login.cookie })).status, 401);

  const native = await request("auth/login", {}, credentials);
  assert.equal(native.cookies.length, 0);
  assert.ok(native.body.accessToken && native.body.refreshToken);
  const bearer = { authorization: "Bearer " + native.body.accessToken };
  assert.equal((await request("users/me", bearer)).status, 200);
  assert.equal((await request("users/me", { ...web, ...bearer })).status, 401);
  const body = { refreshToken: native.body.refreshToken };
  assert.equal((await request("auth/refresh", web, body)).status, 401);

  const refresh = () => request("auth/refresh", session, {});
  const results = await Promise.all([refresh(), refresh()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  const winner = results.find(r => r.status === 200);
  checkWeb(winner);
  assert.equal(results.find(r => r.status === 401).cookies.length, 0);
  const rotated = { ...web, cookie: winner.cookie };
  const logout = await request("auth/logout", rotated, body);
  assert.equal(logout.status, 200);
  assert.equal(logout.cookies.length, 2);
  assert.ok(logout.cookies.every(c => c.includes("Expires=Thu, 01 Jan 1970")));
  assert.equal((await request("auth/refresh", rotated, {})).status, 401);
  const mobile = await request("auth/refresh", {}, body);
  assert.ok(mobile.body.accessToken && mobile.body.refreshToken);
  assert.equal(mobile.cookies.length, 0);
});

test("expired cookie preserves the refresh signal", async () => {
  const expired = jwt.sign({ userId: user.id }, process.env.JWT_ACCESS_SECRET, { expiresIn: -1 });
  const response = await request("users/me", { ...web, cookie: "__Host-xc_access=" + expired });
  assert.equal(response.status, 401);
  assert.equal(response.body.code, "TOKEN_EXPIRED");
});

test("chat separates browser cookies from native tokens even with an Android origin", async () => {
  const login = await request("auth/login", web, credentials);
  const { accessToken } = (await request("auth/login", {}, credentials)).body;
  let authenticate;
  initChatSocket({ use(fn) { authenticate = fn; }, on() {} });
  const allowed = (headers, token) => {
    let ok = false;
    authenticate({ handshake: { headers, auth: { token } } }, err => { ok = !err; });
    return ok;
  };
  assert.ok(allowed({ origin, cookie: login.cookie }));
  assert.ok(!allowed({ origin: "https://other.example.test", cookie: login.cookie }));
  assert.ok(!allowed({ cookie: login.cookie }));
  assert.ok(!allowed({ origin }, accessToken));
  assert.ok(allowed({}, accessToken));
  const foreign = { origin: "https://api.example.test" };
  const android = { ...foreign, "x-xchango-client": "native" };
  assert.ok(allowed(android, accessToken));
  assert.ok(!allowed({ ...android, cookie: login.cookie }));
  assert.ok(!allowed({ ...android, origin, cookie: login.cookie }));
  assert.ok(!allowed(foreign, accessToken));
  const acceptsTransport = headers => new Promise(resolve => {
    socketOptions.allowRequest({ headers }, (error, ok) => resolve(!error && ok));
  });
  assert.ok(await acceptsTransport(android));
  assert.ok(await acceptsTransport({ origin }));
  assert.ok(await acceptsTransport({}));
  assert.ok(!await acceptsTransport(foreign));
});
