// Run with both workspaces installed and a local MongoDB. No device required.
// Real API, Axios interceptors and database. Platform and SecureStore are doubles.
const http = require("node:http");
const { createRequire } = require("node:module");
const { createHash, randomUUID } = require("node:crypto");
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
  "expo-crypto": {
    randomUUID,
    CryptoDigestAlgorithm: { SHA256: "sha256" },
    digestStringAsync: async (algorithm, value) => createHash(algorithm).update(value).digest("hex"),
  },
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
  let api = loadClientModule("./src/api/client.js");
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
  const attempts = [];
  const logouts = [];
  let loseResponses = 0;
  let holdRotation = false;
  let rotated;
  const rotation = new Promise(resolve => { rotated = resolve; });
  let release;
  const resume = new Promise(resolve => { release = resolve; });
  axios.interceptors.request.use(config => {
    const id = config.headers.get("X-Refresh-Request-Id");
    if (config.url.endsWith("/auth/refresh")) {
      assert.match(id, /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i);
      assert.equal(JSON.parse(saved.get("pendingRefresh")).requestId, id);
      attempts.push(id);
    }
    if (config.url.endsWith("/auth/logout")) logouts.push(id);
    return config;
  });
  axios.interceptors.response.use(async response => {
    if (!response.config.url.endsWith("/auth/refresh")) return response;
    if (loseResponses > 0) {
      loseResponses--;
      throw new axios.AxiosError("Simulated lost response", "ERR_NETWORK", response.config);
    }
    if (holdRotation) {
      // Logout between the server commit and the client receiving the new pair.
      rotated();
      await resume;
    }
    return response;
  });
  await delay(3300);
  const responses = await Promise.all([profile(), profile(), profile()]);
  assert(responses.every(r => r.status === 200));
  assert.equal(attempts.length, 1);
  assert(!saved.has("pendingRefresh"));
  assert(saved.get("refreshToken") !== first);
  console.log("PASS three expired requests, one rotation");
  stage = "lost refresh response and restart";
  const beforeLoss = saved.get("refreshToken");
  await delay(3300);
  loseResponses = 2;
  await assert.rejects(profile(), { code: "ERR_NETWORK" });
  assert.equal(attempts.length, 3);
  assert.notEqual(attempts[1], attempts[0]);
  assert.equal(attempts[1], attempts[2]);
  assert.equal(saved.get("refreshToken"), beforeLoss);
  api = loadClientModule("./src/api/client.js");
  assert(await api.canRestoreSession());
  assert.equal((await profile()).status, 200);
  assert.equal(attempts.length, 4);
  assert.equal(attempts[3], attempts[1]);
  assert.notEqual(saved.get("refreshToken"), beforeLoss);
  assert(!saved.has("pendingRefresh"));
  console.log("PASS bounded network retry and recovery after native restart");
  stage = "logout while refreshing";
  await delay(3300);
  holdRotation = true;
  const pending = profile().then(() => true, () => false);
  await Promise.race([rotation, delay(5000, null, { ref: false }).then(() => assert.fail())]);
  await api.endSession();
  assert.equal(logouts[0], attempts[4]);
  assert.notEqual(attempts[4], attempts[3]);
  assert.equal(saved.size, 0);
  assert.equal((await User.findById(user.id)).refreshTokens.length, 0);
  console.log("PASS logout during rotation clears local and remote credentials");
  stage = "fresh login and logout";
  await api.authenticate("/auth/login", credentials);
  const replacement = saved.get("refreshToken");
  release();
  assert.equal(await pending, false);
  assert.equal(saved.get("refreshToken"), replacement);
  assert.equal((await User.findById(user.id)).refreshTokens.length, 1);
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
