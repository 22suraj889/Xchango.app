const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const errorHandler = require("./middlewares/error.middleware");

const app = express();

// ─── Core Middleware ───────────────────────────────────────

// CORS — allow all origins for mobile app (tighten in production)
app.use(cors());

// Parse JSON bodies (limit to 30MB for image data)
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));

// ─── Health Check ──────────────────────────────────────────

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
    error: `Route ${req.method} ${req.originalUrl} not found.`,
  });
});

// ─── Global Error Handler ──────────────────────────────────

app.use(errorHandler);

module.exports = app;
