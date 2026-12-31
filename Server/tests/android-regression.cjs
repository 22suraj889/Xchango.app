// Run on a dedicated, unlocked Android emulator with Expo Go. See AGENTS.md.
const assert = require("node:assert/strict");
const { promisify } = require("node:util");
const { execFile, spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const path = require("node:path");
const { deviceCommand } = require("../../Client/scripts/startDevice.cjs");
const { startFixture } = require("./helpers/android-fixture.cjs");

const serial = process.env.ANDROID_SERIAL;
const metroPort = 8083;
const apiPort = 5016;
const ports = [metroPort, apiPort].map(port => "tcp:" + port);
const xmlPath = "/data/local/tmp/xchango-regression.xml";
const adbExec = promisify(execFile);
async function adb(...args) {
  try {
    const { stdout } = await adbExec("adb", ["-s", serial, ...args.map(String)], {
      timeout: 15000, maxBuffer: 4 * 1024 * 1024, windowsHide: true,
    });
    return stdout.trim();
  } catch {
    // Do not put input text (including disposable passwords) into test reports.
    throw new Error("ADB failed during " + args.slice(0, 2).join(" "));
  }
}
const input = (...args) => adb("shell", "input", ...args);

async function until(label, check, timeout = 25000) {
  const end = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await delay(300);
  } while (Date.now() < end);
  throw new Error("Timed out waiting for " + label);
}

// Use the actual accessibility bounds rather than recorded tap coordinates.
async function screen() {
  await adb("shell", "uiautomator", "dump", xmlPath);
  const xml = await adb("shell", "cat", xmlPath);
  return Array.from(xml.matchAll(/<node\s[^>]+>/g), ([tag]) => {
    // UIAutomator may encode emoji as decimal or hexadecimal XML references.
    const attr = key => (tag.match(new RegExp(' ' + key + '="([^"]*)"'))?.[1] || "")
      .replace(/&#(\d+|x[\da-f]+);/gi, (_, code) =>
        String.fromCodePoint(Number(code.replace(/^x/i, "0x"))));
    const [left, top, right, bottom] = attr("bounds").match(/\d+/g).map(Number);
    return {
      text: attr("text"), description: attr("content-desc"), type: attr("class"),
      x: Math.floor((left + right) / 2), y: Math.floor((top + bottom) / 2),
    };
  });
}

function find(nodes, label) {
  return nodes.find(n => n.text === label || n.description === label);
}

const visible = (label, timeout) => until(label, async () => find(await screen(), label), timeout);
const tap = node => input("tap", node.x, node.y);
const click = async label => tap(await visible(label));

async function navigate(name) {
  await click("Show navigation menu");
  await click(name);
}

async function hideKeyboard() {
  await delay(400);
  if ((await adb("shell", "dumpsys", "input_method")).includes("mInputShown=true")) {
    await input("keyevent", "BACK");
    await delay(450);
  }
}

async function login(account) {
  await click("Email");
  for (const value of [account.email, account.password]) {
    assert.ok(/^[a-zA-Z0-9@.-]+$/.test(value), "Unexpected test input");
    await input("text", value);
    if (value === account.email) await input("keyevent", "TAB");
  }
  await hideKeyboard();
  await click("Login");
  await visible("+ Add Item");
}

async function offlineRefresh(f) {
  await navigate("My Items");
  await visible("Blue Bicycle");
  await navigate("Home");
  await visible("+ Add Item");
  f.setListingsOffline(true);
  await navigate("My Items");
  await visible("Connection lost. Check your network and retry.");
  assert.ok(find(await screen(), "Blue Bicycle"), "Refresh failure hid the last successful list");
  await click("Retry");
  await visible("Connection lost. Check your network and retry.");
  f.setListingsOffline(false);
  await click("Retry");
  await until("successful refresh clears the warning", async () => {
    const nodes = await screen();
    return find(nodes, "Blue Bicycle") && !find(nodes, "Retry");
  });
  await navigate("Home");
  console.log("PASS loaded listings remain visible during outage, offline retry and online recovery");
}

async function listings(f, width, height) {
  const swipe = async down => {
    const x = Math.floor(width / 2);
    const start = Math.floor(height * 0.83), end = Math.floor(height * 0.27);
    await input("swipe", x, down ? start : end, x, down ? end : start, 120);
    await delay(1200);
  };
  await click("+ Add Item");
  await visible("e.g. Vintage Guitar, Study Desk");
  await swipe(true);
  await click("List Item");
  await swipe(false);
  await visible("Item name is required");
  assert.equal((await f.inspect()).listings.length, 1);
  await f.createListing();
  await navigate("My Items");
  await visible("TestLamp");
  await click("✏️ Edit");
  await click("TestLamp");
  await input("keyevent", "MOVE_END");
  await input("text", "Edited");
  await hideKeyboard();
  await swipe(true);
  await click("Save Changes");
  await visible("TestLampEdited");
  const lamp = (await f.inspect()).listings.find(row => row.name === "TestLampEdited");
  assert.equal(lamp?.worth, 125);
  assert.equal(lamp.images, 1);
  await click("🗑 Delete");
  await visible("Delete Item");
  await click("DELETE");
  await until("only original listing remains", async () => (await f.inspect()).listings.length === 1);
  assert.deepEqual((await f.inspect()).listings.map(row => row.name), ["Blue Bicycle"]);
  await visible("Blue Bicycle");
  console.log("PASS invalid form, API creation, Android edit and deletion with stored values checked");
}

async function exchange(f) {
  await f.request();
  await navigate("Exchanges");
  await visible("PENDING");
  await click("Accept");
  await visible("Exchange accepted! Chat created.");
  await click("OK");
  await click("History (7 Days)");
  await visible("ACCEPTED");
  const nodes = await screen();
  for (const label of ["Blue Bicycle", "Red Guitar"]) assert.ok(find(nodes, label), label);
  const state = await f.inspect();
  assert.equal(state.exchanges.length, 1);
  assert.equal(state.exchanges[0].status, "ACCEPTED");
  assert.equal(state.listings.length, 0);
  assert.equal(state.chats, 1);
  console.log("PASS requester API offer, Android acceptance, both history names and one chat");
}

async function chat(f) {
  await f.send("Away");
  await navigate("Chats");
  await visible("Away");
  await visible("1");
  await click("TestRequester");
  const waitRead = () => until("owner joined with no unread", async () => {
    const state = await f.inspect();
    return state.joined && state.unread === 0;
  });
  await waitRead();
  await f.disconnect();
  await visible("Connection lost. Reconnecting…");
  await f.send("MissedOne");
  await f.send("MissedTwo");
  const gap = await f.inspect();
  assert.equal(gap.joined, false);
  assert.equal(gap.unread, 2);
  await f.reconnect();
  await waitRead();
  await f.send("LiveAgain");
  await visible("LiveAgain");
  await waitRead();
  const nodes = await screen();
  let previous = -1;
  for (const text of ["MissedOne", "MissedTwo", "LiveAgain"]) {
    const rows = nodes.filter(n => n.text === text);
    assert.equal(rows.length, 1, text + " should appear once");
    assert.ok(rows[0].y > previous, "recovered messages should be chronological");
    previous = rows[0].y;
  }
  await click("Type a message...");
  await input("text", "AndroidReply");
  await hideKeyboard();
  await click("Send message");
  await visible("AndroidReply");
  const { messages, unread } = await f.inspect();
  assert.equal(unread, 0);
  assert.deepEqual(messages.slice(1).map(m => m.text), [
    "Away", "MissedOne", "MissedTwo", "LiveAgain", "AndroidReply",
  ]);
  assert.equal(messages.at(-1).sender, "owner");
  // A lost response is not evidence that the server rejected the message.
  for (const timing of ["before", "after"]) {
    const body = "LostAck" + timing;
    f.dropMessageResponse(timing);
    await click("Type a message...");
    await input("text", body);
    await hideKeyboard();
    await click("Send message");
    await visible("Delivery uncertain. Retry to check the chat.");
    await click("Retry");
    await until("one saved reply, cleared warning and empty composer", async () => {
      const nodes = await screen();
      return !find(nodes, "Retry") && find(nodes, "Type a message...") &&
        nodes.filter(node => node.text === body).length === 1;
    });
    const afterRetry = await f.inspect();
    assert.equal(afterRetry.messages.filter(m => m.text === body).length, 1);
    assert.equal(afterRetry.messagePosts, 1, "Retry must never repeat the POST");
    console.log("PASS lost reply", timing, "headers, one POST and one stored message");
  }
  await navigate("Logout");
  await visible("Welcome back");
  console.log("PASS unread badge, two missed messages recovered once in order, live delivery, reply, logout");
}

async function run() {
  assert.match(serial || "", /^emulator-\d+$/, "Set ANDROID_SERIAL to a dedicated emulator");
  assert.equal(await adb("shell", "getprop", "sys.boot_completed"), "1");
  const size = (await adb("shell", "wm", "size")).split(" ").at(-1).split("x").map(Number);
  const reverse = await adb("reverse", "--list");
  for (const port of ports) assert.ok(!reverse.includes(port), port + " already forwarded");
  const { args, env } = deviceCommand(["--usb", "--api-port", String(apiPort), "--max-workers", "1"], {}, process.env);
  const metro = spawn(process.execPath, [...args, "--port", String(metroPort)], {
    cwd: path.resolve(__dirname, "../../Client"), windowsHide: true, stdio: "inherit",
    env: { ...env, CI: "1", EXPO_OFFLINE: "1" },
  });
  let fixture;
  const mapped = [];
  try {
    await until("isolated Expo server", async () => {
      assert.equal(metro.exitCode, null, "Expo stopped early");
      const res = await fetch("http://127.0.0.1:" + metroPort + "/status").catch(() => null);
      return res && (await res.text()).includes("packager-status:running");
    }, 60000);
    fixture = await startFixture();
    for (const port of ports) {
      await adb("reverse", port, port);
      mapped.push(port);
    }
    await adb("shell", "am", "force-stop", "host.exp.exponent");
    await adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d",
      "exp://127.0.0.1:" + metroPort, "host.exp.exponent");
    await visible("Welcome back", 90000);
    await login(fixture.owner);
    await offlineRefresh(fixture);
    await listings(fixture, ...size);
    await exchange(fixture);
    await chat(fixture);
  } finally {
    metro.kill();
    await Promise.all([
      ...mapped.map(port => adb("reverse", "--remove", port)),
      adb("shell", "rm", "-f", xmlPath),
      fixture?.close(),
    ]);
    console.log("PASS fixture and ADB cleanup");
  }
}

run().catch(error => {
  console.error(error.message, error.stack?.split("\n")[1]);
  process.exitCode = 1;
});
