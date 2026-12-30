const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema({
  _id: String,
  scope: String,
  version: String,
  digest: String,
  ready: Boolean,
  remaining: Number,
  resendAt: Date,
  expiresAt: { type: Date, expires: 0 },
});

module.exports = mongoose.model("OtpChallenge", otpSchema);
