const { randomInt, randomUUID, createHmac, timingSafeEqual } = require("node:crypto");
const env = require("../config/env");

const delivery = require("./otpDelivery");
const Challenge = require("../modules/auth/otp.model");
const productionReady = () => env.NODE_ENV === "production" && delivery.configured();
const mockEnabled = () => env.NODE_ENV === "development";
const otpUnavailable = (res) => {
  if (mockEnabled() || productionReady()) return false;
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

const failure = otpStatus => Object.assign(new Error("OTP request failed."), { otpStatus });

function normalize(channel, value) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) throw failure(400);
  const destination = value.trim().toLowerCase();
  if (channel === "sms") {
    const match = /^(?:\+?91)?([6-9]\d{9})$/.exec(destination);
    if (match) return "+91" + match[1];
  } else {
    const [local, domain, extra] = destination.split("@");
    if (destination.length <= 254 && local.length <= 64 && domain && extra === undefined &&
        /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*$/.test(local) &&
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
      return destination;
    }
  }
  throw failure(400);
}

const digest = (...parts) => createHmac("sha256", env.JWT_VERIFICATION_SECRET)
  .update(JSON.stringify(["otp-v1", ...parts])).digest("hex");

function identity(purpose, value, userId) {
  const channel = purpose.endsWith("-phone") ? "sms" : "email";
  const destination = normalize(channel, value);
  const _id = digest("destination", channel, destination);
  const scope = digest("scope", _id, purpose, userId);
  return { channel, destination, _id, scope };
}

async function requestOTP(purpose, value, userId) {
  if (typeof value !== "string" || !value.trim()) throw failure(400);
  const code = generateOTP();
  if (mockEnabled()) {
    storeOTP(purpose, value, code, userId);
    return purpose.endsWith("-phone") ? sendOTP(value, code) : sendEmailOTP(value, code);
  }
  if (!productionReady()) throw failure(503);

  const { channel, destination, _id, scope } = identity(purpose, value, userId);
  // The unique destination key also throttles sends across accounts and purposes.
  const now = Date.now();
  const version = randomUUID();
  try {
    await Challenge.updateOne(
      { _id, resendAt: { $lte: new Date(now) } },
      { $set: {
        scope, version, remaining: 5, ready: false,
        digest: digest("code", scope, version, code),
        resendAt: new Date(now + 60000),
        expiresAt: new Date(now + OTP_EXPIRY_MS),
      } },
      { upsert: true }
    );
  } catch (err) {
    if (err.code === 11000) throw failure(429);
    throw err;
  }

  // Pending challenges are never valid. A late provider response cannot
  // activate or invalidate a replacement challenge.
  try {
    await delivery.deliver(channel, destination, code);
  } catch (err) {
    await Challenge.updateOne({ _id, version }, { $unset: { digest: 1 } });
    throw failure(err?.otpStatus || 502);
  }
  const result = await Challenge.updateOne(
    { _id, version, expiresAt: { $gt: new Date() } }, { $set: { ready: true } }
  );
  if (!result.matchedCount) throw failure(502);
}

async function consumeOTP(purpose, value, code, userId) {
  if (typeof value !== "string" || typeof code !== "string") throw failure(400);
  if (mockEnabled()) return verifyOTP(purpose, value, code, userId);
  if (!productionReady()) throw failure(503);
  const { _id, scope } = identity(purpose, value, userId);
  const active = { _id, scope, ready: true, remaining: { $gt: 0 } };
  const row = await Challenge.findOne({ ...active, expiresAt: { $gt: new Date() } }).lean();
  if (!row) return false;
  const candidate = digest("code", scope, row.version, code);
  const valid = timingSafeEqual(Buffer.from(row.digest), Buffer.from(candidate));
  const result = await Challenge.updateOne(
    { ...active, version: row.version, expiresAt: { $gt: new Date() } },
    valid ? { $set: { ready: false }, $unset: { digest: 1 } } : { $inc: { remaining: -1 } }
  );
  return valid && result.modifiedCount === 1;
}

function matchesProof(proof, field, value) {
  if (proof.purpose !== "signup-" + field || !proof[field]) return false;
  if (mockEnabled() && proof[field] === value) return true;
  const channel = field === "phone" ? "sms" : "email";
  return normalize(channel, proof[field]) === normalize(channel, value);
}

module.exports = {
  generateOTP, storeOTP, verifyOTP, sendOTP, sendEmailOTP, otpUnavailable,
  requestOTP, consumeOTP, matchesProof,
};
