import axios from "axios";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { Platform } from "react-native";
import { getItem, setItem, deleteItem } from "../utils/storage";

const web = Platform.OS === "web";

function resolveApiUrl() {
  const loopback = ["localhost", "127.0.0.1", "[::1]"];
  const preview = web && typeof window !== "undefined" && loopback.includes(window.location.hostname);
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  const fallback = web ? "http://localhost:5000/api" : "http://10.0.2.2:5000/api";
  const url = new URL(configured || fallback);
  if (preview && loopback.includes(url.hostname)) url.hostname = window.location.hostname;
  const allowHttp = __DEV__ || (preview && loopback.includes(url.hostname));
  if (
    (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) ||
    !url.pathname.endsWith("/api") || url.search || url.hash || url.username || url.password
  ) {
    throw new Error("Set EXPO_PUBLIC_API_URL to an HTTPS endpoint ending in /api");
  }
  return url.href;
}

export const API_BASE_URL = resolveApiUrl();
const browserOptions = {
  withCredentials: true,
  headers: { "X-Xchango-Client": "web" },
};
const client = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: web,
  headers: { "Content-Type": "application/json", ...(web ? browserOptions.headers : {}) },
});

let sessionId = 0;
let refreshing = null;
let pendingWrite = Promise.resolve();
const listeners = new Set();

export function onSessionEnd(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Serialize native writes so logout always follows an in-progress token save.
function writeTokens(operation) {
  const result = pendingWrite.then(operation);
  pendingWrite = result.catch(() => {});
  return result;
}

// These counters coordinate tabs. They never contain credentials or user data.
const accountKey = "xc.account";
const rotationKey = "xc.rotation";
const logoutKey = "xc.logoutPending";
function browserStorage() {
  if (!web || typeof window === "undefined") return null;
  try {
    const storage = window.localStorage;
    storage.setItem("xc.storageCheck", "1");
    const readable = storage.getItem("xc.storageCheck") === "1";
    storage.removeItem("xc.storageCheck");
    return readable ? storage : null;
  } catch {
    return null;
  }
}

const store = browserStorage();
export const storageBlocked = web && !store;
let account = store?.getItem(accountKey);
const changed = () => web && (!store || account !== store.getItem(accountKey));

function changeAccount(action) {
  account = action + ":" + (Number(account?.split(":")[1] || 0) + 1);
  store.setItem(accountKey, account);
}

function withSessionLock(task) {
  // The queue also serializes operations within a tab without Web Locks.
  return navigator.locks?.request
    ? navigator.locks.request("xchango-session", task)
    : writeTokens(task);
}

async function flushLogout() {
  if (!store.getItem(logoutKey)) return;
  await axios.post(API_BASE_URL + "/auth/logout", {}, { ...browserOptions, timeout: 10000 });
  store.removeItem(logoutKey);
}

if (store) {
  window.addEventListener("storage", event => {
    if (event.key !== accountKey || !changed()) return;
    account = store.getItem(accountKey);
    clearSession();
    if (account?.startsWith("login:")) window.location.reload();
  });
  window.addEventListener("online", () => {
    if (store.getItem(logoutKey)) withSessionLock(flushLogout).catch(() => {});
  });
}

export async function canRestoreSession() {
  if (!web) return (await getItem("accessToken")) && (await getItem("refreshToken"));
  if (!store) return false;
  if (!store.getItem(logoutKey)) return true;
  await withSessionLock(flushLogout);
  return false;
}

export async function clearSession() {
  sessionId++;
  refreshing = null;
  listeners.forEach(listener => listener());
  if (web) return;
  const cleanup = writeTokens(async () => {
    const results = await Promise.allSettled([
      deleteItem("accessToken"), deleteItem("refreshToken"), deleteItem("pendingRefresh"),
    ]);
    if (results.some(result => result.status === "rejected")) {
      console.warn("Session storage cleanup failed");
    }
  });
  await cleanup;
}

async function saveTokens({ accessToken, refreshToken }, id) {
  try {
    await writeTokens(async () => {
      if (id !== sessionId || !accessToken || !refreshToken) throw new Error("Invalid session");
      await setItem("refreshToken", refreshToken);
      if (id !== sessionId) throw new Error("Session changed");
      await setItem("accessToken", accessToken);
      await deleteItem("pendingRefresh");
    });
  } catch (error) {
    if (id === sessionId) await clearSession();
    throw error;
  }
  if (id !== sessionId) throw new Error("Session changed");
}

export function authenticate(path, payload) {
  const id = sessionId;
  const signIn = async () => {
    if (web) await flushLogout();
    if (id !== sessionId || changed()) throw new Error("Session changed");
    const { data } = await client.post(path, payload, { timeout: 20000 });
    if (data.success) {
      refreshing = null;
      sessionId++;
      if (web) changeAccount("login");
      else await saveTokens(data, sessionId);
    }
    return data;
  };
  return web ? withSessionLock(signIn) : signIn();
}

export async function endSession() {
  if (web) {
    if (changed()) return clearSession();
    store.setItem(logoutKey, "1");
    changeAccount("logout");
    await clearSession();
    try {
      await withSessionLock(flushLogout);
    } catch {
      console.warn("Sign-out will retry when online");
    }
    return;
  }
  // Queue the old credential read before cleanup, then invalidate the UI and
  // outstanding requests synchronously. A new login queues after cleanup.
  const previous = writeTokens(async () => {
    const token = await getItem("refreshToken");
    const requestId = token && await nativeRequestId(token, false);
    return { token, requestId };
  }).catch(() => {
    console.warn("Session storage unavailable");
  });
  await clearSession();
  const old = await previous;
  if (old) await revokeNativeToken(old.token, old.requestId);
}

async function revokeNativeToken(refreshToken, requestId) {
  if (refreshToken) {
    try {
      await axios.post(`${API_BASE_URL}/auth/logout`, { refreshToken }, {
        timeout: 10000,
        headers: requestId ? { "X-Refresh-Request-Id": requestId } : {},
      });
    } catch {
      console.warn("Remote sign-out failed");
    }
  }
}

client.interceptors.request.use(async config => {
  config._sessionId ??= sessionId;
  if (web) {
    if (changed() || store.getItem(logoutKey) || config._sessionId !== sessionId) {
      throw new Error("Session changed");
    }
    config._rotation = store.getItem(rotationKey);
    return config;
  }
  await pendingWrite;
  const token = await getItem("accessToken");
  if (config._sessionId !== sessionId) throw new Error("Session changed");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function refreshBrowser(request) {
  await withSessionLock(async () => {
    if (changed() || request._sessionId !== sessionId || store.getItem(logoutKey)) {
      throw new Error("Session changed");
    }
    // Another tab may have already rotated the cookie while we waited.
    if (store.getItem(rotationKey) !== request._rotation) return;
    await axios.post(API_BASE_URL + "/auth/refresh", {}, { ...browserOptions, timeout: 15000 });
    store.setItem(rotationKey, String(Number(request._rotation) + 1));
  });
}

// Called inside the native storage queue. The digest also handles a restart
// between saving a new credential and deleting the previous pending attempt.
async function nativeRequestId(token, create) {
  const raw = await getItem("pendingRefresh");
  if (!raw && !create) return;
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, token);
  if (raw) {
    const pending = JSON.parse(raw);
    if (pending.digest === digest && pending.requestId) return pending.requestId;
  }
  if (!create) return;
  const requestId = randomUUID();
  await setItem("pendingRefresh", JSON.stringify({ digest, requestId }));
  return requestId;
}

async function rotateNative(refreshToken, requestId, id) {
  for (let attempt = 0; ; attempt++) {
    if (id !== sessionId) throw new Error("Session changed");
    try {
      return await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, {
        timeout: 15000,
        headers: { "X-Refresh-Request-Id": requestId },
      });
    } catch (error) {
      // Retry once only for lost responses, never an HTTP rejection or cancellation.
      if (attempt || error.response ||
          !["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT", "ECONNRESET"].includes(error.code)) throw error;
    }
  }
}

async function refreshSession(id) {
  const refreshToken = await getItem("refreshToken");
  if (id !== sessionId) throw new Error("Session changed");
  if (!refreshToken) {
    await clearSession();
    throw new Error("Missing session");
  }
  let rotated;
  try {
    const requestId = await writeTokens(() => {
      if (id !== sessionId) throw new Error("Session changed");
      return nativeRequestId(refreshToken, true);
    });
    const { data } = await rotateNative(refreshToken, requestId, id);
    rotated = data.refreshToken;
    if (id !== sessionId) throw new Error("Session changed");
    await saveTokens(data, id);
  } catch (error) {
    // Rotation may commit on the server after logout. Revoke only that
    // response's credential, never the current account's stored credential.
    if (rotated && id !== sessionId) await revokeNativeToken(rotated);
    // A transient network failure should not erase a valid session.
    if (id === sessionId && [400, 401, 403].includes(error.response?.status)) await clearSession();
    throw error;
  }
}

client.interceptors.response.use(
  response => {
    if (changed() || response.config._sessionId !== sessionId) throw new Error("Session changed");
    return response;
  },
  async error => {
    const request = error.config;
    if (error.response?.status !== 401 || !request || changed() || (!web && !request.headers?.Authorization) ||
        request._sessionId !== sessionId || request._retry ||
        error.response.data?.code !== "TOKEN_EXPIRED") throw error;

    request._retry = true;
    if (web) {
      refreshing ??= refreshBrowser(request)
        .catch(async failure => {
          if (request._sessionId === sessionId && !changed() &&
              [400, 401, 403].includes(failure.response?.status)) await endSession();
          throw failure;
        })
        .finally(() => {
          if (request._sessionId === sessionId) refreshing = null;
        });
      await refreshing;
      return client(request);
    }
    const token = await getItem("accessToken");
    if (request._sessionId !== sessionId) throw error;
    // A late 401 can arrive after a concurrent request already rotated the pair.
    if (request.headers.Authorization === `Bearer ${token}`) {
      refreshing ??= refreshSession(sessionId).finally(() => {
        if (request._sessionId === sessionId) refreshing = null;
      });
      await refreshing;
    }
    return client(request);
  }
);

export default client;
