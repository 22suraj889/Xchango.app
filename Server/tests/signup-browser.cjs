// Run with local MongoDB, Expo web on localhost:8081 and Playwright as in chat-browser.cjs.
// node Server/tests/signup-browser.cjs [production]   (no live delivery in either mode)
const { chromium } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const axios = require("axios");

const mode = process.argv[2] || "development";
assert(["development", "production"].includes(mode));
const production = mode === "production";
const origin = "http://localhost:8081";
const database = "xc_signup_" + randomUUID().replaceAll("-", "");
const email = "pilot@example.test";
const password = randomUUID();
const rejected = "+919876543211";
const phone = "+919876543210";
Object.assign(process.env, {
  NODE_ENV: mode,
  MONGODB_URI: "mongodb://127.0.0.1:27017/" + database,
  ALLOWED_ORIGINS: production ? "https://app.example" : origin,
  JWT_ACCESS_SECRET: randomUUID(),
  JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(),
  DISTANCE_MATRIX_GEOCODING_URL: "",
  RESEND_API_KEY: "fake-email",
  OTP_EMAIL_FROM: "test@example.test",
  MSG91_AUTH_KEY: "fake-sms",
  MSG91_TEMPLATE_ID: "fake-template",
});

const codes = {};
const report = console.log;
console.log = (label, code) => {
  if (label === "[MOCK SMS] OTP:" || label === "[MOCK EMAIL] OTP:") {
    assert(!production);
    codes[label.includes("SMS") ? "phone" : "email"] = String(code);
  }
};
let posts = 0;
axios.defaults.adapter = async () => { throw new Error("Unexpected network request"); };
axios.post = async (url, body, config) => {
  posts++;
  assert(production);
  if (url === "https://api.resend.com/emails") {
    assert.deepEqual(body.to, [email]);
    codes.email = body.text.match(/\b\d{6}\b/)[0];
    return { status: 200, data: { id: "fake-id" } };
  }
  if (url === "https://control.msg91.com/api/v5/otp") {
    if (config.params.mobile === rejected.slice(1)) {
      return { status: 200, data: { type: "error", message: "private-provider-detail" } };
    }
    assert.equal(config.params.mobile, phone.slice(1));
    codes.phone = String(config.params.otp);
    return { status: 200, data: { type: "success", request_id: "fake-id" } };
  }
  throw new Error("Unexpected provider");
};

const env = require("../config/env");
// The isolated production process alone admits the local Expo test page.
if (production) env.origins.push(origin);
require("../utils/geo.util").geocodeAddress = async () => ({
  type: "Point", coordinates: [77, 28],
});
const server = http.createServer(require("../app"));
let browser;
let step = "startup";
async function run() {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + port, "--no-proxy-server"],
  });
  const page = await browser.newPage();
  await page.clock.install();
  page.setDefaultTimeout(12000);
  await page.route("**/*", route => {
    const target = new URL(route.request().url()).origin;
    return [origin, "http://localhost:5000"].includes(target) ? route.continue() : route.abort();
  });
  step = "open signup";
  await page.goto(origin, { timeout: 60000 });
  await page.getByText(/Don't have an account.*Sign Up/i).first().click({ timeout: 45000 });
  const fill = (name, value) => page.getByPlaceholder(name, { exact: true }).last().fill(value);
  async function submit(action, label, index, expectedFailure, failureStatus = 502) {
    step = action;
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith("/api/auth/" + action) && r.request().method() === "POST"),
      page.getByText(label, { exact: true }).nth(index).click(),
    ]);
    step += " HTTP " + response.status();
    if (expectedFailure) {
      assert.equal(response.status(), failureStatus);
      await page.getByRole("alert").and(page.getByText(expectedFailure, { exact: true })).waitFor({ timeout: 4000 });
      assert.equal(await page.getByText("private-provider-detail").count(), 0);
      return;
    }
    assert(response.ok() && (await response.json()).success);
  }
  step = "fill form";
  for (const [name, value] of Object.entries({
    Username: "PilotQA", Password: password, Email: email, "Phone (10 digits or +91)": phone,
    "House Number *": "1", "Building / Apartment *": "Demo", "City *": "Delhi",
    "State *": "Delhi", "Pincode *": "110001",
  })) await fill(name, value);
  for (const channel of ["email", "phone"]) {
    if (production && channel === "phone") {
      await fill("Phone (10 digits or +91)", rejected);
      await submit("send-phone-otp", "Send OTP", 0, "Could not send the verification code. Please try again later.");
      await fill("Phone (10 digits or +91)", phone);
    }
    await submit("send-" + channel + "-otp", "Send OTP", 0);
    await page.getByRole("status").filter({ hasText: "OTP sent to your " + channel + "." }).waitFor();
    assert(/^\d{6}$/.test(codes[channel]));
    const timer = page.getByText(/^Retry \d+s$/);
    await timer.waitFor();
    assert.equal(await page.getByText("Send OTP", { exact: true }).count(), channel === "email" ? 1 : 0);
    if (production && channel === "email") {
      // Advance only the browser clock. The real server still throttles this destination.
      const Challenge = require("../modules/auth/otp.model");
      await fill("Email OTP", codes.email);
      await page.clock.fastForward(61000);
      await submit("send-email-otp", "Resend", 0, "Too many requests. Wait before sending another code.", 429);
      await timer.waitFor();
      assert.equal(posts, 1);
      await Challenge.updateMany({}, { $set: { expiresAt: new Date(0), resendAt: new Date(0) } });
      await submit("verify-email-otp", "Verify", 0, "Invalid or expired code. Check it or request a new one.", 400);
      await page.clock.fastForward(61000);
      await submit("send-email-otp", "Resend", 0);
      await timer.waitFor();
      assert.equal(await page.getByPlaceholder("Email OTP").inputValue(), "");
    }
    await fill(channel === "email" ? "Email OTP" : "Phone OTP", codes[channel]);
    await submit("verify-" + channel + "-otp", "Verify", 0);
    await page.getByRole("status").filter({ hasText: channel === "email" ? "Email verified!" : "Phone verified!" }).waitFor();
  }
  assert.equal(posts, production ? 4 : 0);
  await submit("signup", "Create Account", 1);
  step = "login";
  const login = await fetch("http://127.0.0.1:" + port + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert(login.ok && (await login.json()).user.email === email);
  report(mode + " browser signup, email and phone verification and API login passed");
}

// Playwright errors can contain form inputs. Report only the failing stage.
run().catch(() => {
  console.error(mode + " signup failed at " + step);
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  server.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) await db.dropDatabase();
  await mongoose.disconnect();
  process.exit(process.exitCode || 0);
});
