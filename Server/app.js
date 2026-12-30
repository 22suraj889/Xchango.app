const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const errorHandler = require("./middlewares/error.middleware");

const app = express();

// ─── Core Middleware ───────────────────────────────────────

const { origins, allowsOrigin } = require("./config/env");
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  if (!allowsOrigin(req.headers.origin)) {
    return res.status(403).json({ success: false, error: "Origin not allowed." });
  }
  next();
});
app.use(cors({ origin: origins, credentials: true }));
app.use("/api", require("./utils/webSession").identifyClient);

// Only item writes carry large base64 image arrays.
const parseUpload = express.json({ limit: "30mb" });
const parseJson = express.json({ limit: "64kb" });
app.use((req, res, next) => {
  const upload = (req.method === "POST" && /^\/api\/items\/?$/.test(req.path)) ||
    (req.method === "PUT" && /^\/api\/items\/[a-f0-9]{24}\/?$/i.test(req.path));
  (upload ? parseUpload : parseJson)(req, res, next);
});

function validField([key, value]) {
  if (!/^[a-z][a-z0-9_]*$/i.test(key)) return false;
  if (key === "images" || key === "messageIds") {
    return Array.isArray(value) && value.every(entry => typeof entry === "string");
  }
  if (key === "location") {
    const point = value?.coordinates;
    return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
      Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
  }
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}
app.use((req, res, next) => {
  req.body ??= {};
  if (Array.isArray(req.body) || !Object.entries(req.body).every(validField) ||
      Object.values(req.query).some(value => typeof value !== "string")) {
    return res.status(400).json({ success: false, error: "Invalid request fields." });
  }
  next();
});

// ─── Health Check ──────────────────────────────────────────

// Public. No parameters. Returns process status, timestamp and uptime without checking the database.
// The global origin policy can still reject the probe with 403.
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ─── API Routes ────────────────────────────────────────────

app.use("/api", routes);

// ─── 404 Handler ───────────────────────────────────────────

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found.",
  });
});

// ─── Global Error Handler ──────────────────────────────────

app.use(errorHandler);

module.exports = app;
