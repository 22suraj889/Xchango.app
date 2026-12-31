// Run with Expo web on localhost:8081 and MongoDB on localhost:27017.
// Install @playwright/test and Chromium in a separate test workspace, then set
// NODE_PATH to its node_modules and run node Server/tests/chat-browser.cjs.
const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const database = "xc_browser_" + randomUUID().replaceAll("-", "");
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/" + database;
process.env.JWT_ACCESS_SECRET = randomUUID();
process.env.JWT_REFRESH_SECRET = randomUUID();
const app = require("../app");
const User = require("../modules/auth/auth.model");
const { Chat, Message } = require("../modules/chats/chat.model");
const { generateAccessToken } = require("../config/jwt");
const { initChatSocket, socketOptions } = require("../modules/chats/chat.socket");
let dropReply;
let attempts = 0;
const server = http.createServer((req, res) => {
  if (dropReply && req.method === "POST" && req.url.endsWith("/messages") && ++attempts === 1) {
    res.end = () => {
      if (dropReply === "before") return res.destroy();
      res.flushHeaders();
      setTimeout(() => res.destroy(), 50);
    };
  }
  app(req, res);
});
const io = new Server(server, socketOptions);
app.set("io", io);
initChatSocket(io);

const exact = (page, text) => page.getByText(text, { exact: true });
async function navigate(page, name) {
  await page.getByRole("button", { name: /drawer|menu/i }).first().click();
  await exact(page, name).filter({ visible: true }).first().click();
}

async function send(page, text) {
  await page.getByPlaceholder("Type a message...").fill(text);
  await exact(page, "Send").click();
  await expect(exact(page, text)).toHaveCount(1);
}

let browser;
async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const password = randomUUID();
  const users = await User.create(["Reader", "Writer"].map((username, i) => ({
    username, email: username.toLowerCase() + "@example.test", password,
    phone: "+1202555014" + i, houseNumber: "1", building: "Test",
    city: "Delhi", state: "Delhi", pincode: "110001",
    location: { type: "Point", coordinates: [77.21, 28.63] },
  })));
  const chat = await Chat.create({ participants: users.map(user => user.id) });
  const token = generateAccessToken({ userId: users[0].id });
  async function counts() {
    const get = async path => {
      const response = await fetch("http://127.0.0.1:" + port + "/api/chats" + path, {
        headers: { Authorization: "Bearer " + token },
      });
      expect(response.status).toBe(200);
      return response.json();
    };
    const [list, total] = await Promise.all([get(""), get("/unread-count")]);
    return [list.chats.find(c => c._id === chat.id).unreadCount, total.unreadCount];
  }

  // Route only this browser's local API/socket traffic to the isolated server.
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + port, "--no-proxy-server"],
  });
  const pages = [];
  for (const [index, user] of users.entries()) {
    const page = await browser.newPage();
    pages.push(page);
    page.setDefaultTimeout(10000);
    await page.goto("http://localhost:8081", { timeout: 60000 });
    await page.getByPlaceholder("Email", { exact: true }).fill(user.email, { timeout: 45000 });
    await page.getByPlaceholder("Password", { exact: true }).fill(password);
    await exact(page, "Login").click();
    await navigate(page, "Chats");
    await exact(page, users[1 - index].username).last().click();
    await page.getByPlaceholder("Type a message...").waitFor();
  }
  const [reader, writer] = pages;
  const room = () => io.sockets.adapter.rooms.get("chat:" + chat.id)?.size || 0;
  await expect.poll(room).toBe(2);
  await send(writer, "Live");
  await expect(exact(reader, "Live")).toBeVisible();
  await expect.poll(counts).toEqual([0, 0]);

  await reader.context().setOffline(true);
  const socket = [...io.sockets.sockets.values()].find(s => s.user.userId === users[0].id);
  socket?.conn.close();
  await expect.poll(room).toBe(1);
  await send(writer, "Missed one");
  await send(writer, "Missed two");
  expect(await counts()).toEqual([2, 2]);
  await reader.context().setOffline(false);
  await expect.poll(room, { timeout: 20000 }).toBe(2);
  await send(writer, "Reconnected");
  const texts = ["Live", "Missed one", "Missed two", "Reconnected"];
  for (const text of texts) await expect(exact(reader, text)).toHaveCount(1);
  await expect.poll(counts).toEqual([0, 0]);
  const positions = await Promise.all(texts.map(async text => (await exact(reader, text).boundingBox()).y));
  expect(positions).toEqual([...positions].sort((a, b) => a - b));

  await navigate(reader, "Home");
  await expect.poll(room).toBe(1);
  await send(writer, "While away");
  await expect.poll(counts).toEqual([1, 1]);
  await navigate(reader, "Chats");
  await expect(exact(reader, "While away")).toBeVisible();
  await expect.poll(counts).toEqual([0, 0]);
  console.log("PASS: ordered reconnect, no duplicates, live and away unread counts, reopen");

  // Span two history pages. A live event after reconnect must not hide the older page.
  await expect.poll(room).toBe(2);
  await reader.context().setOffline(true);
  const connection = [...io.sockets.sockets.values()].find(s => s.user.userId === users[0].id);
  connection?.conn.close();
  await expect.poll(room).toBe(1);
  await Message.insertMany(Array.from({ length: 105 }, (_, n) => ({
    chat: chat.id, sender: users[1].id, text: "Backlog " + n,
  })));
  expect(await counts()).toEqual([105, 105]);
  await reader.context().setOffline(false);
  await expect.poll(room, { timeout: 20000 }).toBe(2);
  await send(writer, "After backlog");
  await expect(exact(reader, "After backlog")).toBeVisible();
  await expect.poll(counts, { timeout: 10000 }).toEqual([0, 0]);
  console.log("PASS: all 105 missed messages acknowledged across page boundaries");

  // The peer can receive a socket event before the sender gets the HTTP response.
  // Wait for the HTTP outcome before checking the number of stored messages.
  const composer = writer.getByPlaceholder("Type a message...");
  for (const timing of ["before", "after"]) {
    attempts = 0;
    dropReply = timing;
    const body = "Interrupted " + timing;
    await composer.fill(body);
    await exact(writer, "Send").click();
    const uncertain = exact(writer, "Delivery uncertain. Retry to check the chat.");
    await expect.poll(async () => await uncertain.isVisible() || (await composer.inputValue()) === "").toBe(true);
    if (timing === "after") await expect(uncertain).toBeVisible();
    if (await uncertain.isVisible()) await exact(writer, "Retry").click();
    await expect(composer).toHaveValue("");
    expect(await Message.countDocuments({ chat: chat.id, text: body })).toBe(1);
    await expect(exact(reader, body)).toHaveCount(1);
    await expect(exact(writer, body)).toHaveCount(1);
    if (timing === "after") expect(attempts).toBe(1);
    console.log("PASS dropped chat reply", timing, "headers, POSTs", attempts, "saved once");
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  io.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) {
    await db.dropDatabase();
  }
  await mongoose.disconnect();
  // The application's rate limiter keeps a cleanup interval alive.
  process.exit(process.exitCode || 0);
});
