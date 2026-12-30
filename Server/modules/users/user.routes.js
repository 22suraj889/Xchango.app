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

// All user routes return 401 for a missing, invalid or expired access token.
// otpLimiter shares 10 requests per IP per minute (429). Delivery errors return 502 or 503.
router.use(auth);


// Return the signed-in user without a lookup parameter. A missing account returns 404.
router.get("/me", getProfile);

// Set username and return the user. Fewer than three trimmed characters return 400, a taken name 409.
router.put("/update-username", updateUsername);

// Confirm OTP dispatch to newEmail. An address used by another account returns 409.
router.post("/send-email-update-otp", otpLimiter, sendEmailUpdateOtp);

// Verify newEmail and otp for this account and return the updated user. Bad or expired codes return 400.
router.put("/update-email", otpLimiter, updateEmail);

// Confirm OTP dispatch to newPhone for this account. Missing or invalid numbers return 400.
router.post("/send-phone-update-otp", otpLimiter, sendPhoneUpdateOtp);

// Verify newPhone and otp and return the updated user. Bad or expired codes return 400.
router.put("/update-phone", otpLimiter, updatePhone);

// Geocode houseNumber, building, city, state and pincode, with optional landmark and country.
// Return the updated user or 400 if required fields are missing or the address cannot be located.
router.put("/update-address", updateAddress);

// Use the same address fields as update-address to complete the signed-in profile and return the user.
// Optional phone requires a matching phoneVerificationToken. Invalid proofs or addresses return 400.
router.put("/complete-profile", otpLimiter, completeProfile);

module.exports = router;
