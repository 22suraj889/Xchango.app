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

// Rate limit auth endpoints: 10 requests per minute
const authLimiter = rateLimit(10, 60 * 1000);

router.post("/send-phone-otp", authLimiter, sendOtpHandler);
router.post("/send-email-otp", authLimiter, sendEmailOtpHandler);
router.post("/verify-phone-otp", authLimiter, verifyPhoneOtpHandler);
router.post("/verify-email-otp", authLimiter, verifyEmailOtpHandler);

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/google", authLimiter, googleAuth);
router.post("/refresh", refreshTokenHandler);
router.post("/logout", logout);

module.exports = router;
