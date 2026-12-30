// Run with both workspaces installed and a local MongoDB. No device required.
// Real API, Axios interceptors and database. Platform and SecureStore are doubles.
const http = require("node:http");
const { createRequire } = require("node:module");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const fromClient = createRequire(require.resolve("../../Client/package.json"));
const babel = fromClient("@babel/core");
const axios = fromClient("axios");
const database = "xc_native_" + randomUUID().replaceAll("-", "");
Object.assign(process.env, {
  NODE_ENV: "test", MONGODB_URI: "mongodb://127.0.0.1:27017/" + database,
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(), JWT_ACCESS_EXPIRY: "3s",
});
const server = http.createServer(require("../app"));
const User = require("../modules/auth/auth.model");
const { initChatSocket, socketOptions } = require("../modules/chats/chat.socket");
const io = new (require("socket.io").Server)(server, socketOptions);
initChatSocket(io);
const saved = new Map();
const deps = {
  axios,
  "react-native": { Platform: { OS: "android" } },
  "expo-secure-store": {
    getItemAsync: async key => saved.get(key) ?? null,
    setItemAsync: async (key, value) => { saved.set(key, value); },
    deleteItemAsync: async key => { saved.delete(key); },
  },
};

function loadClientModule(path) {
  const { code } = babel.transformFileSync(fromClient.resolve(path), {
    babelrc: false, configFile: false,
    plugins: [fromClient.resolve("@babel/plugin-transform-modules-commonjs")],
  });
  const result = {};
  const lookup = name => {
    if (!Object.hasOwn(deps, name)) throw new Error("Unexpected dependency");
    return deps[name];
  };
  new Function("exports", "require", "__DEV__", code)(result, lookup, true);
  return result;
}

let stage = "setup";
async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = "http://127.0.0.1:" + server.address().port;
  process.env.EXPO_PUBLIC_API_URL = address + "/api";
  const credentials = { email: "mobile@example.test", password: randomUUID() };
  const user = await User.create({
    ...credentials, username: "Tester", phone: "+12025550143", phoneVerified: true,
    houseNumber: "1", building: "Test", city: "Delhi", state: "Delhi", pincode: "110001",
    location: { type: "Point", coordinates: [77.21, 28.63] },
  });
  deps["../utils/storage"] = loadClientModule("./src/utils/storage.js");
  const api = loadClientModule("./src/api/client.js");
  const profile = () => api.default.get("/users/me");
  stage = "native login and restore";
  await api.authenticate("/auth/login", credentials);
  const first = saved.get("refreshToken");
  assert(first && saved.get("accessToken") && await api.canRestoreSession());
  assert.equal((await profile()).data.user._id, user.id);
  console.log("PASS native login, restore and bearer profile");
  stage = "Android-style WebSocket";
  const socket = fromClient("socket.io-client").io(address, {
    transports: ["websocket"], reconnection: false, timeout: 4000,
    extraHeaders: { Origin: address, "X-Xchango-Client": "native" },
    auth: { token: saved.get("accessToken") },
  });
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    assert.equal(io.sockets.sockets.get(socket.id)?.user.userId, user.id);
  } finally {
    socket.close();
  }
  console.log("PASS native WebSocket with Android-style Origin");
  stage = "concurrent refresh";
  let count = 0;
  let rotated;
  const rotation = new Promise(resolve => { rotated = resolve; });
  axios.interceptors.response.use(async response => {
    if (response.config.url.endsWith("/auth/refresh") && ++count === 2) {
      // Logout between the server commit and the client receiving the new pair.
      rotated();
      await delay(350);
    }
    return response;
  });
  await delay(3300);
  const responses = await Promise.all([profile(), profile(), profile()]);
  assert(responses.every(r => r.status === 200));
  assert.equal(count, 1);
  assert(saved.get("refreshToken") !== first);
  console.log("PASS three expired requests, one rotation");
  stage = "logout while refreshing";
  await delay(3300);
  const pending = profile().then(() => true, () => false);
  await Promise.race([rotation, delay(5000, null, { ref: false }).then(() => assert.fail())]);
  await api.endSession();
  assert.equal(await pending, false);
  assert.equal(saved.size, 0);
  assert.equal((await User.findById(user.id)).refreshTokens.length, 0);
  console.log("PASS logout during rotation clears local and remote credentials");
  stage = "fresh login and logout";
  await api.authenticate("/auth/login", credentials);
  assert.equal((await profile()).status, 200);
  await api.endSession();
  assert.equal(saved.size, 0);
  assert.equal((await User.findById(user.id)).refreshTokens.length, 0);
  console.log("PASS native re-login and ordinary logout");
}

run().catch(error => {
  console.error("Failed", stage, error.name, error.stack?.split("\n").find(l => l.includes("native-session.cjs")));
  process.exitCode = 1;
}).finally(async () => {
  io.close();
  if (mongoose.connection.readyState === 1 && mongoose.connection.host === "127.0.0.1" &&
      mongoose.connection.name === database) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
