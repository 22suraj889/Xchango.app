const express = require("express");
const router = express.Router();
const rateLimit = require("../../middlewares/rateLimit.middleware");
const otpLimiter = rateLimit(10, 60 * 1000);
const auth = require("../../middlewares/auth.middleware");
const {
  getProfile,
  updateUsername,
  sendEmailUpdateOtp,
  updateEmail,
  sendPhoneUpdateOtp,
  updatePhone,
  updateAddress,
  completeProfile,
} = require("./user.controller");

// All user routes require authentication
router.use(auth);

router.get("/me", getProfile);
router.put("/update-username", updateUsername);
router.post("/send-email-update-otp", otpLimiter, sendEmailUpdateOtp);
router.put("/update-email", otpLimiter, updateEmail);
router.post("/send-phone-update-otp", otpLimiter, sendPhoneUpdateOtp);
router.put("/update-phone", otpLimiter, updatePhone);
router.put("/update-address", updateAddress);
router.put("/complete-profile", otpLimiter, completeProfile);

module.exports = router;
