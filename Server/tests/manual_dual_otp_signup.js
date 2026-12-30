
const { 
  verifyPhoneOtpHandler, 
  verifyEmailOtpHandler, 
  signup 
} = require("../modules/auth/auth.controller");
const { storeOTP } = require("../utils/otp.util");
const User = require("../modules/auth/auth.model");
const mongoose = require("mongoose");

// Mock Express Request/Response
const mockRes = () => {
  const res = {};
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.body = data;
    return res;
  };
  return res;
};

async function run() {
  console.log("--- Testing Dual OTP Signup Flow ---");

  // Cleanup
  await User.deleteMany({ email: "test_otp@example.com" });

  // 1. Setup Known OTPs
  const phone = "9999999999";
  const email = "test_otp@example.com";
  const otp = "123456";

  storeOTP("signup-phone", phone, otp);
  storeOTP("signup-email", email, otp);

  // 2. Verify Phone
  console.log("Step 1: Verifying Phone OTP...");
  const reqPhone = { body: { phone, otp } };
  const resPhone = mockRes();
  await verifyPhoneOtpHandler(reqPhone, resPhone, (err) => console.error(err));
  
  if (!resPhone.body.success) {
    console.error("❌ Phone Verification Failed:", resPhone.body);
    process.exit(1);
  }
  const phoneToken = resPhone.body.token;
  console.log("✅ Phone Verified. Token:", phoneToken ? "Received" : "Missing");

  // 3. Verify Email
  console.log("Step 2: Verifying Email OTP...");
  const reqEmail = { body: { email, otp } };
  const resEmail = mockRes();
  await verifyEmailOtpHandler(reqEmail, resEmail, (err) => console.error(err));

  if (!resEmail.body.success) {
    console.error("❌ Email Verification Failed:", resEmail.body);
    process.exit(1);
  }
  const emailToken = resEmail.body.token;
  console.log("✅ Email Verified. Token:", emailToken ? "Received" : "Missing");

  // 4. Signup with Tokens
  console.log("Step 3: Signing up with Tokens...");
  const reqSignup = {
    body: {
      username: "otp_test_user",
      email,
      password: "password123",
      phone,
      phoneVerificationToken: phoneToken,
      emailVerificationToken: emailToken,
      houseNumber: "1",
      building: "Test Bld",
      city: "Test City",
      state: "TS",
      pincode: "111111",
      country: "India"
    }
  };
  const resSignup = mockRes();
  await signup(reqSignup, resSignup, (err) => console.error(err));

  if (resSignup.body.success) {
    console.log("✅ Signup Successful!", resSignup.body.user.username);
  } else {
    console.error("❌ Signup Failed:", resSignup.body);
    process.exit(1);
  }

  // 5. Cleanup
  await User.deleteMany({ email: "test_otp@example.com" });
  console.log("--- Test Complete ---");
  process.exit(0);
}

// Connect to DB (Required for User model)
mongoose.connect("mongodb://localhost:27017/xchango")
  .then(() => run())
  .catch(err => console.error("DB Connect Error:", err));
