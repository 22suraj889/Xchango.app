const dotenv = require("dotenv");
const path = require("path");

// Load .env from Server root
dotenv.config({ path: path.resolve(__dirname, "../.env") });

module.exports = {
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
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  DISTANCE_MATRIX_GEOCODING_API_KEY: process.env.DISTANCE_MATRIX_GEOCODING_API_KEY || "",
  DISTANCE_MATRIX_GEOCODING_URL: process.env.DISTANCE_MATRIX_GEOCODING_URL || "",
  JWT_TOKEN_EXPIRY: process.env.JWT_TOKEN_EXPIRY || "10m",
};
