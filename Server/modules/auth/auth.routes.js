const express = require("express");
const router = express.Router();
const rateLimit = require("../../middlewares/rateLimit.middleware");
const {
  sendOtpHandler,
  signup,
  login,
  googleAuth,
  refreshTokenHandler,
  logout,
  sendEmailOtpHandler,
  verifyPhoneOtpHandler,
  verifyEmailOtpHandler,
} = require("./auth.controller");

// Routes using authLimiter share 10 requests per IP per minute (429 with Retry-After).
// OTP delivery can fail upstream (502) or be unavailable (503).
// Sessions use HttpOnly cookies on web and accessToken and refreshToken in native responses.
const authLimiter = rateLimit(10, 60 * 1000);

// Public. Send a signup code to phone and confirm dispatch. Invalid numbers return 400.
router.post("/send-phone-otp", authLimiter, sendOtpHandler);

// Public. Send a signup code to email and confirm dispatch. Registered addresses return 409.
router.post("/send-email-otp", authLimiter, sendEmailOtpHandler);

// Public. Exchange phone and otp for a phone verification token. Invalid codes return 400.
router.post("/verify-phone-otp", authLimiter, verifyPhoneOtpHandler);

// Public. Exchange email and otp for an email verification token. Invalid codes return 400.
router.post("/verify-email-otp", authLimiter, verifyEmailOtpHandler);

// Public. Supply username, password, email, phone, emailVerificationToken, phoneVerificationToken,
// houseNumber, building, city, state and pincode. Returns user and session (201).
// Invalid proofs or address return 400. Duplicate accounts return 409.
router.post("/signup", authLimiter, signup);

// Public. Email and password return the user and session. Missing fields return 400, bad credentials 401.
router.post("/login", authLimiter, login);

// Public. A Google idToken returns the user and session. Invalid identity returns 401,
// an email tied to another sign-in method returns 409 and missing configuration returns 503.
router.post("/google", authLimiter, googleAuth);

// Rotate the refresh cookie or native refreshToken for a new session. Invalid tokens return 401.
// Native retries can reuse the same X-Refresh-Request-Id (UUID v4). Malformed IDs return 400.
router.post("/refresh", refreshTokenHandler);

// Clear web cookies or revoke the supplied native refreshToken. Logout also succeeds without a token.
// A native retry ID can revoke a rotated token after an interrupted refresh. Invalid ID format returns 400.
router.post("/logout", logout);

module.exports = router;
