const { verifyAccessToken } = require("../config/jwt");
const { accessCookie } = require("../utils/webSession");

/**
 * Middleware to protect routes.
 * Extracts the web session cookie or native Bearer token,
 * verifies it, and attaches decoded user to req.user.
 */
const auth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    const token = req.webSession ? accessCookie(req.headers)
      : !req.headers.origin && authHeader?.startsWith("Bearer ") && authHeader.slice(7);
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Access denied. No token provided.",
      });
    }

    const decoded = verifyAccessToken(token);

    req.user = {
      userId: decoded.userId,
      email: decoded.email,
    };

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        error: "Token expired. Please refresh your token.",
        code: "TOKEN_EXPIRED",
      });
    }

    return res.status(401).json({
      success: false,
      error: "Invalid token.",
    });
  }
};

module.exports = auth;
