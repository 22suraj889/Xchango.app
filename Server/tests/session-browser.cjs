// Same local Playwright, Expo and MongoDB prerequisites as chat-browser.cjs.
const { chromium } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");

const database = "xc_sessions_" + randomUUID().replaceAll("-", "");
const origin = "http://localhost:8081";
Object.assign(process.env, {
  NODE_ENV: "development", ALLOWED_ORIGINS: origin,
  MONGODB_URI: "mongodb://127.0.0.1:27017/" + database,
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(), JWT_ACCESS_EXPIRY: "6s",
});
const server = http.createServer(require("../app"));
const User = require("../modules/auth/auth.model");
const menu = page => page.getByRole("button", { name: /drawer|menu/i }).first();
const email = page => page.getByPlaceholder("Email", { exact: true });
const expire = () => new Promise(resolve => setTimeout(resolve, 6500));
let browser;
let stage;
async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const credentials = { email: "tester@example.test", password: randomUUID() };
  const user = await User.create({
    ...credentials, username: "Tester", phone: "+12025550143", phoneVerified: true,
    houseNumber: "1", building: "Test", city: "Delhi", state: "Delhi", pincode: "110001",
    location: { type: "Point", coordinates: [77.21, 28.63] },
  });
  async function device(path, body) {
    const response = await fetch("http://127.0.0.1:" + port + "/api/auth/" + path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  const mobile = await device("login", credentials);
  assert(mobile.refreshToken && mobile.accessToken);
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + port, "--no-proxy-server"],
  });
  const context = await browser.newContext();
  context.setDefaultTimeout(15000);
  await context.route("**/*", route =>
    [origin, "http://localhost:5000"].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
  const page = await context.newPage();
  const refreshes = [];
  const post = action => response => response.url().endsWith("/api/auth/" + action) &&
    response.request().method() === "POST";
  context.on("response", response => {
    if (post("refresh")(response)) refreshes.push(response);
  });
  const cookies = async () => (await context.cookies()).filter(c => c.name.startsWith("xc_"));
  async function login() {
    await email(page).fill(credentials.email);
    await page.getByPlaceholder("Password", { exact: true }).fill(credentials.password);
    const result = page.waitForResponse(post("login"));
    await page.getByText("Login", { exact: true }).click();
    const response = await result;
    assert.equal(response.status(), 200);
    assert(!/accessToken|refreshToken/.test(await response.text()));
    await menu(page).waitFor();
  }
  stage = "login and legacy cleanup";
  await page.addInitScript(() => {
    if (!localStorage.getItem("keep")) {
      for (const store of [sessionStorage, localStorage]) {
        store.setItem("keep", "yes");
        store.setItem("accessToken", "legacy");
        store.setItem("refreshToken", "legacy");
      }
    }
  });
  await page.goto(origin, { timeout: 60000 });
  await email(page).waitFor({ timeout: 50000 });
  await login();
  const first = await cookies();
  assert.equal(first.length, 2);
  assert(first.every(c => c.httpOnly && c.sameSite === "Strict" && c.expires === -1));
  assert(first.some(c => c.name === "xc_refresh" && c.path === "/api/auth"));
  assert(await page.evaluate(() => !document.cookie.includes("xc_") &&
    [sessionStorage, localStorage].every(s =>
      !s.getItem("accessToken") && !s.getItem("refreshToken") && s.getItem("keep") === "yes")));
  console.log("PASS login, HttpOnly flags, legacy cleanup");
  stage = "two-tab refresh";
  const other = await context.newPage();
  await other.goto(origin);
  await menu(other).waitFor();
  await expire();
  await Promise.all([page, other].map(async tab => {
    await tab.reload();
    await menu(tab).waitFor();
  }));
  assert.deepEqual(refreshes.map(r => r.status()), [200]);
  assert(!/accessToken|refreshToken/.test(await refreshes[0].text()));
  assert(!refreshes[0].request().postData()?.includes("refreshToken"));
  const rotated = await cookies();
  assert(first.every(c => rotated.some(r => r.name === c.name && r.value !== c.value)));
  console.log("PASS two tabs, one refresh, both cookies rotated");
  stage = "logout";
  await menu(page).click();
  const logout = page.waitForResponse(post("logout"));
  await page.getByText("Logout", { exact: true }).filter({ visible: true }).first().click();
  assert.equal((await logout).status(), 200);
  await Promise.all([email(page).waitFor(), email(other).waitFor()]);
  assert.equal((await cookies()).length, 0);
  await page.reload();
  await email(page).waitFor();
  assert((await device("refresh", { refreshToken: mobile.refreshToken })).accessToken);
  console.log("PASS cross-tab logout, reload, independent bearer session");
  stage = "offline logout";
  await other.close();
  await login();
  await menu(page).click();
  await context.setOffline(true);
  await page.getByText("Logout", { exact: true }).filter({ visible: true }).first().click();
  await email(page).waitFor();
  assert.equal((await cookies()).length, 2);
  const retry = page.waitForResponse(post("logout"));
  await context.setOffline(false);
  assert.equal((await retry).status(), 200);
  await page.reload();
  await email(page).waitFor();
  assert.equal((await cookies()).length, 0);
  console.log("PASS offline logout retries when online");

  stage = "rejected refresh";
  await login();
  await User.updateOne({ _id: user.id }, { $set: { refreshTokens: [] } });
  await expire();
  await page.reload();
  await email(page).waitFor();
  assert.deepEqual(refreshes.map(r => r.status()), [200, 401]);
  console.log("PASS revoked refresh returns to login");
}

run().catch(error => {
  console.error("Session test failed", stage, error.name, error.stack?.split("\n").find(l => l.includes("session-browser.cjs")));
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  server.close();
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === database &&
      mongoose.connection.host === "127.0.0.1") await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
