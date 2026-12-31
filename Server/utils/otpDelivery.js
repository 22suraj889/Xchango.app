const axios = require("axios");
const env = require("../config/env");

// Signup needs both channels. Never send half a signup or use live keys locally.
function configured() {
  return env.NODE_ENV === "production" &&
    [env.RESEND_API_KEY, env.OTP_EMAIL_FROM, env.MSG91_AUTH_KEY, env.MSG91_TEMPLATE_ID]
      .every(value => typeof value === "string" && value.trim() && !/[\r\n]/.test(value));
}

const failure = otpStatus => Object.assign(new Error("OTP delivery failed."), { otpStatus });
const limits = { timeout: 8000, maxRedirects: 0, maxContentLength: 65536 };

async function deliver(channel, destination, code) {
  if (!configured()) throw failure(503);
  if (!["email", "sms"].includes(channel) || !/^\d{6}$/.test(code)) throw failure(400);
  let response;
  try {
    if (channel === "email") {
      response = await axios.post("https://api.resend.com/emails", {
        from: env.OTP_EMAIL_FROM,
        to: [destination],
        subject: "Your Xchango verification code",
        text: `Your Xchango verification code is ${code}. It expires in 5 minutes. Do not share this code.`,
      }, {
        ...limits,
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
      });
    } else {
      // MSG91 requires the country code without '+'. Never log the request URL.
      response = await axios.post("https://control.msg91.com/api/v5/otp", {}, {
        ...limits,
        headers: { authkey: env.MSG91_AUTH_KEY },
        params: {
          template_id: env.MSG91_TEMPLATE_ID,
          mobile: destination.slice(1),
          otp: code,
          otp_length: 6,
          otp_expiry: 5,
        },
      });
    }
  } catch (error) {
    // Axios errors retain request headers, query strings and payloads.
    throw failure(error.response?.status === 429 ? 429 : 502);
  }
  const { status, data } = response;
  const receipt = channel === "email" ? data?.id : data?.type === "success" && data.request_id;
  if (status < 200 || status >= 300 || typeof receipt !== "string" || !receipt.trim()) {
    throw failure(502);
  }
}

module.exports = { configured, deliver };
