const { randomInt } = require("node:crypto");
const env = require("../config/env");

// No delivery provider is configured. Never accept development OTPs elsewhere.
const mockEnabled = () => env.NODE_ENV === "development";
const otpUnavailable = (res) => {
  if (mockEnabled()) return false;
  res.status(503).json({ success: false, error: "OTP delivery is unavailable." });
  return true;
};

const otpStore = new Map();
const OTP_EXPIRY_MS = 5 * 60 * 1000;
const generateOTP = () => String(randomInt(100000, 1000000));
const keyFor = (purpose, destination, userId) =>
  JSON.stringify([purpose, destination.trim().toLowerCase(), userId]);

const storeOTP = (purpose, destination, code, userId) => {
  if (!mockEnabled()) return;
  const key = keyFor(purpose, destination, userId);
  const entry = { code, expiresAt: Date.now() + OTP_EXPIRY_MS, remaining: 5 };
  otpStore.set(key, entry);
  setTimeout(() => {
    if (otpStore.get(key) === entry) otpStore.delete(key);
  }, OTP_EXPIRY_MS).unref();
};

const verifyOTP = (purpose, destination, code, userId) => {
  if (!mockEnabled()) return false;
  const key = keyFor(purpose, destination, userId);
  const entry = otpStore.get(key);
  if (!entry) return false;
  const expired = Date.now() >= entry.expiresAt;
  const valid = !expired && entry.code === code;
  if (expired || valid || --entry.remaining <= 0) otpStore.delete(key);
  return valid;
};

// Local developers read the mock code in their own terminal.
const sendOTP = async (_phone, code) => {
  if (mockEnabled()) console.log("[MOCK SMS] OTP:", code);
};
const sendEmailOTP = async (_email, code) => {
  if (mockEnabled()) console.log("[MOCK EMAIL] OTP:", code);
};

module.exports = { generateOTP, storeOTP, verifyOTP, sendOTP, sendEmailOTP, otpUnavailable };
