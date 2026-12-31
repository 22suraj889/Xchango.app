const axios = require("axios");
const env = require("../../config/env");
const User = require("../auth/auth.model");
const Exchange = require("./exchange.model");

const minute = 60_000;
const maxAttempts = 5;
const configured = () => env.NODE_ENV === "production" &&
  [env.RESEND_API_KEY, env.OTP_EMAIL_FROM].every(value => value?.trim() && !/[\r\n]/.test(value));

// Enqueue within the same conditional write that accepts the exchange. Stay
// well inside Resend's 24-hour idempotency window, including after restarts.
function queueEmail() {
  if (!configured()) return null;
  return { state: "queued", attempts: 0, nextAt: new Date(), expiresAt: new Date(Date.now() + 12 * 60 * minute) };
}

async function send(exchange) {
  const user = await User.findOne({ _id: exchange.requester, emailVerified: true }).select("email").lean();
  if (!user || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(user.email)) return "skipped";

  const name = value => value.replace(/\s+/g, " ").trim();
  try {
    const response = await axios.post("https://api.resend.com/emails", {
      from: env.OTP_EMAIL_FROM,
      to: [user.email],
      subject: "Your Xchango exchange was accepted",
      text: `Your offer of “${name(exchange.offeredItemName)}” for “${name(exchange.requestedItemName)}” was accepted. Open Chats in Xchango to arrange the exchange.`,
    }, {
      timeout: 8000, maxRedirects: 0, maxContentLength: 65536,
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Idempotency-Key": "exchange-accepted/" + exchange._id,
      },
    });
    return response.data?.id ? "sent" : "retry";
  } catch (error) {
    const status = error.response?.status;
    return !status || status >= 500 || [408, 409, 429].includes(status) ? "retry" : "failed";
  }
}

async function deliverNext(id) {
  if (!configured()) return false;
  // A crashed process loses its claim after a minute. The attempt number
  // fences late writes and the stable provider key covers a lost receipt.
  const exchange = await Exchange.findOneAndUpdate({
    ...(id && { _id: id }),
    status: "ACCEPTED",
    "acceptanceEmail.nextAt": { $lte: new Date() },
  }, {
    $inc: { "acceptanceEmail.attempts": 1 },
    $set: { "acceptanceEmail.state": "sending", "acceptanceEmail.nextAt": new Date(Date.now() + minute) },
  }, { returnDocument: "after", sort: { "acceptanceEmail.nextAt": 1 }, timestamps: false })
    .select("+acceptanceEmail").lean();
  if (!exchange) return false;
  const job = exchange.acceptanceEmail;
  const state = job.attempts > maxAttempts || job.expiresAt <= new Date() ? "failed" : await send(exchange);
  const nextAt = new Date(Date.now() + minute * 2 ** (job.attempts - 1));
  const retry = state === "retry" && job.attempts < maxAttempts && nextAt < job.expiresAt;
  job.state = !retry && state === "retry" ? "failed" : state;
  if (retry) job.nextAt = nextAt;
  else delete job.nextAt;
  await Exchange.updateOne({ _id: exchange._id, "acceptanceEmail.attempts": job.attempts },
    { $set: { acceptanceEmail: job } }, { timestamps: false });
  if (job.state === "failed") console.warn("Exchange acceptance email delivery failed.");
  return true;
}

async function dispatchEmail(id) {
  try {
    if (id) return await deliverNext(id);
    for (let i = 0; i < 10; i++) {
      if (!await deliverNext()) break;
    }
  } catch {
    console.warn("Could not process exchange acceptance email queue.");
  }
}

function startEmailWorker() {
  if (!configured()) return;
  dispatchEmail();
  setInterval(dispatchEmail, 30_000).unref();
}

module.exports = { queueEmail, dispatchEmail, deliverNext, startEmailWorker };
