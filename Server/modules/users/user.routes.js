const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  getProfile,
  updateUsername,
  sendEmailUpdateOtp,
  updateEmail,
  completeProfile,
} = require("./user.controller");

// All user routes require authentication
router.use(auth);

router.get("/me", getProfile);
router.put("/update-username", updateUsername);
router.post("/send-email-update-otp", sendEmailUpdateOtp);
router.put("/update-email", updateEmail);
router.put("/complete-profile", completeProfile);

module.exports = router;
