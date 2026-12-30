const dotenv = require("dotenv");
const path = require("path");

// Load .env from Server root
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const production = process.env.NODE_ENV === "production";
const origins = (process.env.ALLOWED_ORIGINS ?? (production ? "" :
  "http://localhost:8081,http://127.0.0.1:8081")).split(",").map(s => s.trim()).filter(Boolean);
if (production) {
  const keys = ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "JWT_VERIFICATION_SECRET"]
    .map(key => process.env[key]?.trim());
  if (keys.some(key => !key || key.length < 32) || new Set(keys).size !== keys.length) {
    throw new Error("Configure three distinct JWT secrets of at least 32 characters.");
  }
  if (!process.env.MONGODB_URI?.trim()) throw new Error("Configure MONGODB_URI.");
  const geo = process.env.DISTANCE_MATRIX_GEOCODING_URL;
  if (geo && !geo.startsWith("https://")) throw new Error("Geocoding requires HTTPS.");
}
if (!origins.length || origins.some(value => {
  try {
    const url = new URL(value);
    return url.origin !== value || value.includes("*") ||
      !(url.protocol === "https:" || (!production && url.protocol === "http:"));
  } catch {
    return true;
  }
})) throw new Error("Configure ALLOWED_ORIGINS with exact web origins.");

module.exports = {
  origins,
  allowsOrigin: origin => origin === undefined || origins.includes(origin),
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGODB_URI:
    process.env.MONGODB_URI || "mongodb://localhost:27017/xchango",
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || "dev-access-secret",
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || "dev-refresh-secret",
  JWT_ACCESS_EXPIRY: process.env.JWT_ACCESS_EXPIRY || "15m",
  JWT_REFRESH_EXPIRY: process.env.JWT_REFRESH_EXPIRY || "30d",
  JWT_VERIFICATION_SECRET:
    process.env.JWT_VERIFICATION_SECRET || "dev-verification-secret",
  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  OTP_EMAIL_FROM: process.env.OTP_EMAIL_FROM || "",
  MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY || "",
  MSG91_TEMPLATE_ID: process.env.MSG91_TEMPLATE_ID || "",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  DISTANCE_MATRIX_GEOCODING_API_KEY: process.env.DISTANCE_MATRIX_GEOCODING_API_KEY || "",
  DISTANCE_MATRIX_GEOCODING_URL: process.env.DISTANCE_MATRIX_GEOCODING_URL || "",
  JWT_TOKEN_EXPIRY: process.env.JWT_TOKEN_EXPIRY || "10m",
};
