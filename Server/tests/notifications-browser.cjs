// Run like chat-browser.cjs with Expo web on localhost:8081 and local MongoDB.
// NODE_PATH must resolve @playwright/test with Chromium installed.
const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const mongoose = require("mongoose");

const database = "xc_notifications_" + randomUUID().replaceAll("-", "");
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/" + database;
process.env.JWT_ACCESS_SECRET = randomUUID();
process.env.JWT_REFRESH_SECRET = randomUUID();
const server = http.createServer(require("../app"));
const User = require("../modules/auth/auth.model");
const Notification = require("../modules/notifications/notification.model");
let browser;

async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const password = randomUUID();
  const [requester, owner] = await User.create(["Requester", "Owner"].map((username, i) => ({
    username, email: username.toLowerCase() + "@example.test", password,
    phone: "+1202555014" + i, houseNumber: "1", building: "Test",
    city: "Delhi", state: "Delhi", pincode: "110001",
    location: { type: "Point", coordinates: [77.21, 28.63] },
  })));
  const accepted = "Exchange Accepted!";
  const ownerTitle = "Owner only request";
  // Distinct times make page boundaries deterministic, with one unread alert beyond page one.
  const now = Date.now();
  const [latest] = await Notification.insertMany(Array.from({ length: 21 }, (_, i) => ({
    user: requester.id, type: i ? "NEW_MESSAGE" : "EXCHANGE_ACCEPTED",
    title: i ? "Message " + i : accepted, body: "Requester alert " + i,
    createdAt: new Date(now - i * 1000),
  })));
  await Notification.create({
    user: owner.id, type: "EXCHANGE_REQUEST", title: ownerTitle, body: "New offer",
  });
  const unread = user => Notification.countDocuments({ user: user.id, read: false });

  // Point only this browser at the disposable API, leaving the dev server untouched.
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + server.address().port, "--no-proxy-server"],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const text = value => page.getByText(value, { exact: true });
  const openDrawer = () => page.getByRole("button", { name: /drawer|menu/i }).first().click();
  async function login(user, count) {
    await page.getByPlaceholder("Email", { exact: true }).fill(user.email, { timeout: 45000 });
    await page.getByPlaceholder("Password", { exact: true }).fill(password);
    await text("Login").click();
    await openDrawer();
    await expect(text(String(count)).filter({ visible: true })).toBeVisible();
    await text("Notifications").filter({ visible: true }).first().click();
    await expect(text(count + " unread")).toBeVisible();
  }
  async function markAll(confirm) {
    const dialog = page.waitForEvent("dialog").then(async prompt => {
      if (confirm) await prompt.accept();
      else await prompt.dismiss();
      return prompt.type();
    });
    const [type] = await Promise.all([dialog, text("Mark all as read").click()]);
    expect(type).toBe("confirm");
  }

  await page.goto("http://localhost:8081", { timeout: 60000 });
  await login(requester, 21);
  await expect(text(accepted)).toBeVisible();
  await expect(text(ownerTitle)).toHaveCount(0);
  await expect(text("Message 20")).toHaveCount(0);
  expect(await unread(requester)).toBe(21);
  await page.getByLabel("Mark as read: " + accepted, { exact: true }).click();
  await expect(text("20 unread")).toBeVisible();
  expect((await Notification.findById(latest.id)).read).toBe(true);
  expect(await unread(requester)).toBe(20);
  await text("Load more").click();
  await expect(text("Message 20")).toBeVisible();
  await expect(text("Load more")).toHaveCount(0);
  console.log("PASS opening preserves unread, individual read persists and second page loads");

  await text("Refresh").click();
  await expect(text("Load more")).toBeVisible();
  await markAll(false);
  await expect(text("20 unread")).toBeVisible();
  expect(await unread(requester)).toBe(20);
  await markAll(true);
  await expect(text("0 unread")).toBeVisible();
  expect(await unread(requester)).toBe(0);
  expect(await unread(owner)).toBe(1);
  await openDrawer();
  await text("Logout").filter({ visible: true }).first().click();
  await login(owner, 1);
  await expect(text(ownerTitle)).toBeVisible();
  await expect(text(accepted)).toHaveCount(0);
  console.log("PASS cancelled and confirmed bulk read across pages, account switch and isolation");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  server.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) {
    await db.dropDatabase();
  }
  await mongoose.disconnect();
  // The application's rate limiter keeps a cleanup interval alive.
  process.exit(process.exitCode || 0);
});
