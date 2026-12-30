// The destination cooldown is one minute. The shared API limiter can ask
// for a shorter wait, returning seconds in the body and Retry-After header.
function retrySeconds(response) {
  const value = Number(response?.headers?.["retry-after"] ?? response?.data?.retryAfter);
  return Number.isSafeInteger(value) && value > 0 ? value : 60;
}

function secondsLeft(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

module.exports = { retrySeconds, secondsLeft };
