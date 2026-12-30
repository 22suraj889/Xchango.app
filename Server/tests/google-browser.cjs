// Run like signup-browser.cjs with the local Expo web client configured.
// Intercept OAuth only in this browser and use synthetic identities only on
// the disposable server. No real Google identities or credentials are used.
const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const http = require("node:http");
const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { OAuth2Client } = require("google-auth-library");
const origin = "http://localhost:8081";
const database = "xc_google_" + randomUUID().replaceAll("-", "");
const email = "google-fixture@example.test";
const subject = randomUUID();
const fixture = randomUUID();
Object.assign(process.env, {
  NODE_ENV: "development", MONGODB_URI: "mongodb://127.0.0.1:27017/" + database,
  JWT_ACCESS_SECRET: randomUUID(), JWT_REFRESH_SECRET: randomUUID(),
  JWT_VERIFICATION_SECRET: randomUUID(), GOOGLE_CLIENT_ID: "fixture",
  ALLOWED_ORIGINS: origin, DISTANCE_MATRIX_GEOCODING_URL: "",
});
let otp;
const report = console.log;
console.log = (label, value) => { if (label === "[MOCK SMS] OTP:") otp = value; };
require("../utils/geo.util").geocodeAddress = async () => ({ type: "Point", coordinates: [77, 28] });
let mode = "cancel";
let checks = 0;
OAuth2Client.prototype.verifyIdToken = async ({ idToken, audience }) => {
  checks++;
  if (idToken !== fixture || audience !== "fixture") throw new Error("Unexpected fixture");
  return { getPayload: () => ({
    email, sub: mode === "conflict" ? "different" : subject, email_verified: true,
    aud: audience, name: "A very long Google display name that exceeds thirty characters",
  }) };
};
const server = http.createServer(require("../app"));
const User = require("../modules/auth/auth.model");
let browser;
let step = "startup";
async function run() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ args: [
    "--host-resolver-rules=MAP localhost:5000 127.0.0.1:" + server.address().port, "--no-proxy-server",
  ] });
  const context = await browser.newContext({ serviceWorkers: "block" });
  let validRequest = false;
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if ([origin, "http://localhost:5000"].includes(url.origin)) return route.continue();
    if (url.origin !== "https://accounts.google.com") return route.abort();
    const q = url.searchParams;
    const state = q.get("state");
    validRequest = !!(state && q.get("client_id") && q.get("redirect_uri") === origin &&
      q.get("response_type") === "id_token");
    if (!validRequest || mode === "cancel") return route.fulfill({ body: "Test provider" });
    const params = new URLSearchParams({state});
    if (mode === "denied") params.set("error","access_denied");
    else params.set("id_token",fixture);
    return route.fulfill({ status: 302, headers: { location: origin + "/#" + params } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const text = label => page.getByText(label, {exact:true}).filter({visible:true}).last();
  const button = text("Continue with Google");
  const api = path => page.waitForResponse(r => r.url().endsWith("/api/" + path) &&
    !["OPTIONS","GET"].includes(r.request().method()));
  const fill = (name,value) => page.getByPlaceholder(name,{exact:true}).last().fill(value);
  async function signIn(next, status) {
    mode = step = next;
    validRequest = false;
    const [response] = await Promise.all([api("auth/google"), button.click()]);
    assert.equal(response.status(), status);
    assert(validRequest);
  }
  await page.goto(origin, { timeout:60000 });
  step = "close popup";
  const [popup] = await Promise.all([page.waitForEvent("popup"), button.click()]);
  await popup.waitForLoadState("domcontentloaded");
  await popup.close();
  await button.waitFor();
  assert.equal(checks,0);
  mode = step = "denied";
  await button.click();
  await page.getByRole("alert").last().waitFor();
  assert.equal(checks,0);
  step = "open signup";
  await page.getByText(/Don't have an account.*Sign Up/i).first().click();
  await page.getByPlaceholder("Email OTP",{exact:true}).waitFor();
  await signIn("signup",200);
  step = "new user";
  await text("Complete Your Profile").waitFor();
  const first = await User.findOne({googleId:subject});
  assert(first.emailVerified && first.username.length <= 30);
  await fill("Phone Number *","+919876543210");
  await Promise.all([api("auth/send-phone-otp"),text("Send OTP").click()]);
  await fill("Enter OTP",otp);
  await Promise.all([api("auth/verify-phone-otp"),text("Verify").click()]);
  await page.getByText(/Phone Verified/).waitFor();
  for (const [key,value] of Object.entries({
    "House Number *":"1","Building / Apartment *":"Demo","City *":"Delhi",
    "State *":"Delhi","Pincode *":"110001",
  })) await fill(key,value);
  step = "profile completion";
  const [profile] = await Promise.all([api("users/complete-profile"),text("Save & Continue").click()]);
  assert(profile.ok());
  const drawer = page.getByRole("button",{name:/drawer|menu/i}).first();
  await drawer.waitFor();
  await page.reload();
  await drawer.waitFor();
  step = "logout";
  await drawer.click();
  await text("Logout").click();
  await button.waitFor();
  await signIn("conflict",409);
  await text("Please use your existing sign-in method.").waitFor();
  await signIn("return",200);
  await drawer.waitFor();
  step = "incomplete returning profile";
  await User.updateOne({ _id:first._id }, { $set: { "location.coordinates":[0,0] } });
  await page.reload();
  await text("Complete Your Profile").waitFor();
  await text("Sign out").click();
  await button.waitFor();
  await signIn("resume",200);
  step = "address only";
  await page.getByText(/Phone Verified/).waitFor();
  for (const [key,value] of Object.entries({
    "House Number *":"1","Building / Apartment *":"Demo","City *":"Delhi",
    "State *":"Delhi","Pincode *":"110001",
  })) await fill(key,value);
  const [updated] = await Promise.all([api("users/complete-profile"),text("Save & Continue").click()]);
  assert(updated.ok());
  await drawer.waitFor();
  step = "stored unverified phone";
  await User.updateOne({ _id:first._id }, { $set: { phoneVerified:false } });
  await page.reload();
  await text("Complete Your Profile").waitFor({timeout:5000});
  await text("Send OTP").waitFor();
  assert.equal(checks,4);
  assert.equal(await User.countDocuments(),1);
  assert.equal((await User.findById(first._id)).googleId,subject);
  report("PASS simulated Google close, denial, signup, verified profile, reload, logout, conflict, return, exit setup and address-only recovery");
}
run().catch(err => {
  console.error("Google web check failed at", step, err.name, err.stack.split("\n").filter(s=>s.includes("google-browser.cjs:")).slice(-2));
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  server.close();
  const db = mongoose.connection;
  if (db.name === database && db.host === "127.0.0.1" && db.readyState === 1) await db.dropDatabase();
  await mongoose.disconnect();
  process.exit(process.exitCode || 0);
});
