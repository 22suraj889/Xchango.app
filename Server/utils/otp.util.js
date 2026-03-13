/**
 * OTP Utility — MOCKED for development.
 *
 * In production, replace sendOTP / sendEmailOTP with actual
 * SMS (Twilio / AWS SNS) and Email (SendGrid / AWS SES) services.
 */

// In-memory OTP store: key -> { code, expiresAt }
const otpStore = new Map();

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Generate a 6-digit OTP code.
 */
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Store an OTP for a given key (phone or email).
 */
const storeOTP = (key, code) => {
  otpStore.set(key, {
    code,
    expiresAt: Date.now() + OTP_EXPIRY_MS,
  });
};

/**
 * Verify an OTP for a given key.
 * Returns true if valid, false otherwise.
 * Deletes the OTP after successful verification.
 */
const verifyOTP = (key, code) => {
  const entry = otpStore.get(key);

  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return false;
  }
  if (entry.code !== code) return false;

  // OTP verified — remove it
  otpStore.delete(key);
  return true;
};

/**
 * Send OTP to phone number — MOCKED.
 * In production, integrate with Twilio / AWS SNS.
 */
const sendOTP = async (phone, code) => {
  console.log(`\n========================================`);
  console.log(`📱 [MOCK SMS] OTP for ${phone}: ${code}`);
  console.log(`========================================\n`);
  return true;
};

/**
 * Send OTP to email — MOCKED.
 * In production, integrate with SendGrid / AWS SES.
 */
const sendEmailOTP = async (email, code) => {
  console.log(`\n========================================`);
  console.log(`📧 [MOCK EMAIL] OTP for ${email}: ${code}`);
  console.log(`========================================\n`);
  return true;
};

module.exports = {
  generateOTP,
  storeOTP,
  verifyOTP,
  sendOTP,
  sendEmailOTP,
};
