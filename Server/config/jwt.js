const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const {
  JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRY,
  JWT_REFRESH_EXPIRY,
} = require("./env");

/**
 * Generate a short-lived access token (default 15 min).
 */
const generateAccessToken = (payload) => {
  return jwt.sign({ ...payload, jti: randomUUID() }, JWT_ACCESS_SECRET, { expiresIn: JWT_ACCESS_EXPIRY });
};

/**
 * Generate a long-lived refresh token (default 30 days).
 */
const generateRefreshToken = (payload, issuance) => {
  // Only the server's saved issuance metadata can reproduce a rotated token.
  const jti = issuance?.jti ?? randomUUID();
  const iat = issuance?.iat ?? Math.floor(Date.now() / 1000);
  return jwt.sign({ ...payload, jti, iat }, JWT_REFRESH_SECRET, {
    expiresIn: JWT_REFRESH_EXPIRY,
  });
};

/**
 * Verify an access token. Returns the decoded payload or throws.
 */
const verifyAccessToken = (token) => {
  return jwt.verify(token, JWT_ACCESS_SECRET, { algorithms: ["HS256"] });
};

/**
 * Verify a refresh token. Returns the decoded payload or throws.
 */
const verifyRefreshToken = (token) => {
  return jwt.verify(token, JWT_REFRESH_SECRET, { algorithms: ["HS256"] });
};

// ─── Verification Token (for OTP) ──────────────────────────

const { JWT_VERIFICATION_SECRET, JWT_TOKEN_EXPIRY } = require("./env");

/**
 * Generate a short-lived verification token (e.g. 10 min).
 * Payload usually contains { phone } or { email }.
 */
const generateVerificationToken = (payload) => {
  return jwt.sign({ ...payload, jti: randomUUID() }, JWT_VERIFICATION_SECRET, { expiresIn: JWT_TOKEN_EXPIRY });
};

/**
 * Verify a verification token.
 */
const verifyVerificationToken = (token) => {
  return jwt.verify(token, JWT_VERIFICATION_SECRET, { algorithms: ["HS256"] });
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  generateVerificationToken,
  verifyVerificationToken,
};
