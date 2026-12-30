/**
 * Simple in-memory rate limiter.
 * No external dependencies — uses a Map with sliding window.
 *
 * @param {number} maxRequests - Max requests allowed in the window
 * @param {number} windowMs - Time window in milliseconds
 */
const rateLimit = (maxRequests = 10, windowMs = 60 * 1000) => {
  const requests = new Map();

  // Clean up expired entries every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [key, data] of requests.entries()) {
      if (now - data.windowStart > windowMs) {
        requests.delete(key);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();

    if (!requests.has(key)) {
      requests.set(key, { count: 1, windowStart: now });
      return next();
    }

    const data = requests.get(key);

    // Reset window if expired
    if (now - data.windowStart > windowMs) {
      requests.set(key, { count: 1, windowStart: now });
      return next();
    }

    // Increment count
    data.count += 1;

    if (data.count > maxRequests) {
      const retryAfter = Math.ceil(
        (data.windowStart + windowMs - now) / 1000
      );

      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        success: false,
        error: "Too many requests. Please try again later.",
        retryAfter,
      });
    }

    next();
  };
};

module.exports = rateLimit;
