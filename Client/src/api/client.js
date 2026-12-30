import axios from "axios";
import { Platform } from "react-native";
import { getItem, setItem, deleteItem } from "../utils/storage";

function resolveApiUrl() {
  const web = Platform.OS === "web";
  const loopback = ["localhost", "127.0.0.1", "[::1]"];
  const preview = web && typeof window !== "undefined" && loopback.includes(window.location.hostname);
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  const fallback = web ? "http://localhost:5000/api" : "http://10.0.2.2:5000/api";
  const url = new URL(configured || fallback);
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
const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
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

export async function clearSession() {
  sessionId++;
  refreshing = null;
  const cleanup = writeTokens(async () => {
    const results = await Promise.allSettled([deleteItem("accessToken"), deleteItem("refreshToken")]);
    if (results.some(result => result.status === "rejected")) {
      console.warn("Session storage cleanup failed");
    }
  });
  listeners.forEach(listener => listener());
  await cleanup;
}

async function saveTokens({ accessToken, refreshToken }, id) {
  try {
    await writeTokens(async () => {
      if (id !== sessionId || !accessToken || !refreshToken) throw new Error("Invalid session");
      await setItem("refreshToken", refreshToken);
      await setItem("accessToken", accessToken);
    });
  } catch (error) {
    if (id === sessionId) await clearSession();
    throw error;
  }
  if (id !== sessionId) throw new Error("Session changed");
}

export function startSession(tokens) {
  refreshing = null;
  return saveTokens(tokens, ++sessionId);
}

export async function endSession() {
  let refreshToken;
  try {
    refreshToken = await getItem("refreshToken");
  } catch {
    console.warn("Session storage unavailable");
  } finally {
    await clearSession();
  }
  if (refreshToken) {
    try {
      await axios.post(`${API_BASE_URL}/auth/logout`, { refreshToken }, { timeout: 10000 });
    } catch {
      console.warn("Remote sign-out failed");
    }
  }
}

client.interceptors.request.use(async config => {
  config._sessionId ??= sessionId;
  await pendingWrite;
  const token = await getItem("accessToken");
  if (config._sessionId !== sessionId) throw new Error("Session changed");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function refreshSession(id) {
  const refreshToken = await getItem("refreshToken");
  if (id !== sessionId) throw new Error("Session changed");
  if (!refreshToken) {
    await clearSession();
    throw new Error("Missing session");
  }
  try {
    const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 });
    await saveTokens(data, id);
  } catch (error) {
    // A transient network failure should not erase a valid session.
    if (id === sessionId && [400, 401, 403].includes(error.response?.status)) await clearSession();
    throw error;
  }
}

client.interceptors.response.use(
  response => {
    if (response.config._sessionId !== sessionId) throw new Error("Session changed");
    return response;
  },
  async error => {
    const request = error.config;
    if (error.response?.status !== 401 || !request?.headers?.Authorization ||
        request._sessionId !== sessionId || request._retry ||
        error.response.data?.code !== "TOKEN_EXPIRED") throw error;

    request._retry = true;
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
