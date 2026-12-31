const cookie = require("cookie");
const { NODE_ENV, allowsOrigin } = require("../config/env");

const secure = NODE_ENV === "production";
const access = secure ? "__Host-xc_access" : "xc_access";
const refresh = secure ? "__Secure-xc_refresh" : "xc_refresh";
// Session cookies intentionally outlive the access JWT so expiry can trigger refresh.
const accessOptions = { httpOnly: true, secure, sameSite: "strict", path: "/" };
const refreshOptions = { ...accessOptions, path: "/api/auth" };

function identifyClient(req, res, next) {
  const origin = req.headers.origin;
  req.webSession = req.headers["x-xchango-client"] === "web";
  const mutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  if (mutation && (origin !== undefined || req.webSession) &&
      !(req.webSession && origin && allowsOrigin(origin))) {
    return res.status(403).json({ success: false, error: "Browser request not allowed." });
  }
  next();
}

function sessionResponse(req, res, tokens) {
  if (!req.webSession) return tokens;
  res.cookie(access, tokens.accessToken, accessOptions);
  res.cookie(refresh, tokens.refreshToken, refreshOptions);
  return {};
}

function clearSession(res) {
  res.clearCookie(access, accessOptions);
  res.clearCookie(refresh, refreshOptions);
}

const accessCookie = headers => cookie.parse(headers.cookie || "")[access];
const refreshCredential = req => req.webSession
  ? cookie.parse(req.headers.cookie || "")[refresh]
  : req.body.refreshToken;

module.exports = { identifyClient, sessionResponse, clearSession, accessCookie, refreshCredential };
