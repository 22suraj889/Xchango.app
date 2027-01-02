// Run like chat-browser.cjs with local MongoDB, Expo web and Playwright Chromium.
const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const database = "xc_trade_" + randomUUID().replaceAll("-", "");
const origin = "http://localhost:8081";
const location = { type: "Point", coordinates: [77.21, 28.63] };
Object.assign(process.env, {
  NODE_ENV: "test", ALLOWED_ORIGINS: origin, RESEND_API_KEY: "", OTP_EMAIL_FROM: "",
  MONGODB_URI: "mongodb://127.0.0.1:27017/" + database,
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
});
// Replace the external geocoder before the item controller imports it.
require("../utils/geo.util").geocodeAddress = async () => location;
const app = require("../app");
const User = require("../modules/auth/auth.model");
const Item = require("../modules/items/item.model");
const Exchange = require("../modules/exchanges/exchange.model");
const { Chat } = require("../modules/chats/chat.model");
const { initChatSocket, socketOptions } = require("../modules/chats/chat.socket");
let listingAttempts = null;
let sendHeaders = true;
const server = http.createServer((req, res) => {
  if (listingAttempts !== null && req.method === "POST" && req.url === "/api/items") {
    listingAttempts++;
    if (listingAttempts === 1) res.end = () => {
      if (!sendHeaders) return res.destroy();
      res.flushHeaders();
      setTimeout(() => res.destroy(), 50);
    };
  }
  app(req, res);
});
const io = new Server(server, socketOptions);
app.set("io", io);
initChatSocket(io);

let browser;
const password = randomUUID();
const text = (page, value) => page.getByText(value, { exact: true }).filter({ visible: true });
async function navigate(page, name) {
  await page.getByRole("button", { name: /drawer|menu/i }).first().click();
  await text(page, name).first().click();
}

async function login(user) {
  // Separate browser contexts keep each account's cookies independent.
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(origin, { timeout: 60000 });
  await page.getByPlaceholder("Email", { exact: true }).fill(user.email, { timeout: 45000 });
  await page.getByPlaceholder("Password", { exact: true }).fill(password);
  await text(page, "Login").click();
  await expect(text(page, "+ Add Item")).toBeVisible();
  return page;
}

async function submitListing(page, name) {
  await text(page, "+ Add Item").click();
  await text(page, "List Item").click();
  await expect(text(page, "Item name is required")).toBeVisible();
  await expect(text(page, "At least one photo is required")).toBeVisible();
  await page.getByPlaceholder("e.g. Vintage Guitar, Study Desk").fill(name);
  await page.getByPlaceholder("e.g. 5000").fill("750");
  const chooser = page.waitForEvent("filechooser");
  await text(page, "Add Photo").click();
  await (await chooser).setFiles({
    name: "item.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWYsAAAAASUVORK5CYII=", "base64"),
  });
  await expect(text(page, "✕")).toBeVisible();
  await text(page, "List Item").click();
}

async function createListing(page, name) {
  await submitListing(page, name);
  await expect(text(page, name)).toBeVisible();
  const item = await Item.findOne({ name });
  expect(item.images).toHaveLength(1);
  expect(item.images[0]).toMatch(/^data:image\/jpeg;base64,.+/);
  expect(item.worth).toBe(750);
  return item;
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Item.init();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const [owner, requester] = await User.create(["Owner", "Requester"].map((username, i) => ({
    username, email: username.toLowerCase() + "@example.test", password, location,
    phone: "+1202555014" + i, houseNumber: "1", building: "Test",
    city: "Delhi", state: "Delhi", pincode: "110001",
  })));
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + server.address().port, "--no-proxy-server"],
  });
  const seller = await login(owner);
  await text(seller, "+ Add Item").click();
  await expect(text(seller, "List Your Item")).toBeVisible();
  await navigate(seller, "Home");
  await expect(text(seller, "List Your Item")).toHaveCount(0);
  await expect(text(seller, "+ Add Item")).toBeVisible();
  console.log("PASS drawer Home returns to the feed from Add Item");

  const draft = await createListing(seller, "Desk");
  await text(seller, "✏️ Edit").click();
  await seller.getByPlaceholder("Enter item name").fill("Oak desk");
  await text(seller, "Save Changes").click();
  await expect(text(seller, "Oak desk")).toBeVisible();
  const edited = await Item.findById(draft.id);
  expect(edited.name).toBe("Oak desk");
  expect(edited.images).toEqual(draft.images);
  seller.once("dialog", dialog => dialog.accept());
  await text(seller, "🗑 Delete").click();
  await expect(text(seller, "No items yet")).toBeVisible();
  expect(await Item.findById(draft.id)).toBeNull();
  console.log("PASS validation, photo upload, saved edit and deletion");

  await seller.reload();
  const requested = await createListing(seller, "Blue bicycle");
  const offered = await Item.create({
    owner: requester.id, name: "Red guitar", images: requested.images, phone: requester.phone,
    location, city: "Delhi", state: "Delhi", pincode: "110001",
  });
  const buyer = await login(requester);
  await buyer.setViewportSize({ width: 340, height: 605 });
  const distance = buyer.getByLabel("Distance in kilometers");
  await text(buyer, "Filter (50km)").click();
  await distance.fill("12");
  await text(buyer, "Cancel").click();
  await text(buyer, "Filter (50km)").click();
  await expect(distance).toHaveValue("50");
  await distance.fill("0");
  await text(buyer, "Apply").click();
  await expect(text(buyer, "Enter a distance greater than zero.")).toBeVisible();
  await distance.fill("12");
  await text(buyer, "Apply").click();
  await expect(text(buyer, "Filter (12km)")).toBeVisible();
  console.log("PASS small-screen distance cancel, validation and apply");

  // Fail one detail load. The user must be able to recover without leaving the page.
  const itemPath = "/items/" + requested.id;
  await buyer.route("**" + itemPath, route => route.abort(), { times: 1 });
  await text(buyer, requested.name).click();
  await expect(text(buyer, "Connection lost. Check your network and retry.")).toBeVisible();
  const detail = buyer.waitForResponse(r => r.url().endsWith(itemPath));
  await text(buyer, "Retry").click();
  const { item } = await (await detail).json();
  for (const field of ["phone", "houseNumber", "building", "location"]) {
    expect(item).not.toHaveProperty(field);
  }
  await text(buyer, "Request exchange").click();
  await text(buyer, offered.name).click();
  await expect(text(buyer, "Exchange request pending")).toBeVisible();
  expect(await Exchange.countDocuments({ status: "PENDING" })).toBe(1);
  expect(await Item.countDocuments({ status: "PENDING" })).toBe(2);
  await navigate(seller, "Exchanges");
  await text(seller, "Accept").click();
  await expect(text(seller, "No exchanges found.")).toBeVisible();
  expect(await Item.countDocuments()).toBe(0);
  expect(await Chat.countDocuments()).toBe(1);
  for (const page of [seller, buyer]) {
    if (page === buyer) await navigate(page, "Exchanges");
    await text(page, "History (7 Days)").click();
    await expect(text(page, "ACCEPTED")).toBeVisible();
    await expect(text(page, requested.name)).toBeVisible();
    await expect(text(page, offered.name)).toBeVisible();
  }
  await navigate(buyer, "Chats");
  await text(buyer, owner.username).click();
  await expect(buyer.getByPlaceholder("Type a message...")).toBeVisible();
  console.log("PASS listing privacy, request, acceptance, both histories and resulting chat");

  // Lose the first page-two response. The native list may request the next
  // page on scroll, while web can expose the explicit Load more control.
  const pages = [];
  await buyer.setViewportSize({ width: 400, height: 605 });
  await buyer.route(/\/api\/items\?/, route => {
    const page = Number(new URL(route.request().url()).searchParams.get("page"));
    pages.push(page);
    if (page === 2 && pages.filter(value => value === 2).length === 1) return route.abort();
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" },
      json: {
        items: (page === 1 ? ["First", "Page 1"] : ["Page 2"]).map(name =>
          ({ _id: name, name, images: [], worth: 10, address: "Delhi" })),
        pagination: { page, hasMore: page === 1 },
      },
    });
  });
  await buyer.reload();
  await text(buyer, "First").hover();
  await buyer.mouse.wheel(0, 900);
  const interrupted = text(buyer, "Connection lost. Check your network and retry.");
  const more = text(buyer, "Load more");
  await expect(more.or(interrupted)).toBeVisible();
  if (await more.isVisible()) await more.click();
  await expect(interrupted).toBeVisible();
  await expect(text(buyer, "Page 1")).toBeVisible();
  await text(buyer, "Retry").click();
  await expect(text(buyer, "Page 2")).toBeVisible();
  await expect(text(buyer, "Page 1")).toHaveCount(1);
  expect(pages).toEqual([1, 2, 2]);
  console.log("PASS pagination retry keeps page one and requests only the failed page");

  await seller.reload();
  listingAttempts = 0;
  await submitListing(seller, "Unconfirmed desk");
  await text(seller, "Check My Items").click();
  await expect(seller.getByText(/My Items already contains .*Unconfirmed desk/)).toBeVisible();
  expect(listingAttempts).toBe(1);
  expect(await Item.countDocuments({ name: "Unconfirmed desk" })).toBe(1);
  console.log("PASS lost listing response, checked My Items with one POST and one stored listing");

  // Without response headers Chromium may replay the transport request itself.
  // Either path must store exactly one listing for this single tap.
  await seller.reload();
  sendHeaders = false;
  listingAttempts = 0;
  await submitListing(seller, "Interrupted upload");
  const check = text(seller, "Check My Items");
  await expect(check.or(text(seller, "Interrupted upload")).first()).toBeVisible();
  if (await check.isVisible()) {
    await check.click();
    await expect(seller.getByText(/My Items already contains .*Interrupted upload/)).toBeVisible();
  }
  expect(await Item.countDocuments({ name: "Interrupted upload" }), "one saved listing per tap").toBe(1);
  console.log("PASS one saved listing after pre-header disconnect");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  await new Promise(resolve => io.close(resolve));
  const db = mongoose.connection;
  if (db.readyState === 1 && db.name === database && db.host === "127.0.0.1") {
    await db.dropDatabase();
  }
  await mongoose.disconnect();
});
