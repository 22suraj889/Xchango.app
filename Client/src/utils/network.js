const READ_TIMEOUT = 15000;
const WRITE_TIMEOUT = 60000;

// An interrupted response does not tell us whether a write was committed.
function isUnconfirmed(error) {
  const status = error?.response?.status;
  return !status || status === 408 || status >= 500;
}

function isTransportError(error) {
  return !error?.response && (error?.request ||
    ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT", "ECONNRESET"].includes(error?.code));
}

function readError(error, fallback) {
  const status = error?.response?.status;
  if (status === 408 || ["ECONNABORTED", "ETIMEDOUT"].includes(error?.code)) {
    return "Request timed out. Check your connection and retry.";
  }
  if (isTransportError(error)) return "Connection lost. Check your network and retry.";
  if (status === 429) return "Too many requests. Please wait before trying again.";
  if (status >= 500) return "Service temporarily unavailable. Please retry shortly.";
  return fallback;
}

function writeError(error, destination, fallback) {
  if (error?.response?.status === 429) return readError(error, fallback);
  if (isUnconfirmed(error)) {
    if (!error?.response && !isTransportError(error)) return fallback;
    return `Couldn’t confirm this change. Check ${destination} before trying again.`;
  }
  const message = error.response.data?.error;
  return typeof message === "string" && message.trim() ? message : fallback;
}

module.exports = { readError, writeError, isUnconfirmed, READ_TIMEOUT, WRITE_TIMEOUT };
