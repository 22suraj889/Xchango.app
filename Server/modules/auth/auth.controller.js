const User = require("./auth.model");
const { randomBytes, randomUUID } = require("node:crypto");
const env = require("../../config/env");
const {
  generateRefreshToken,
  verifyRefreshToken,
  generateVerificationToken,
  verifyVerificationToken,
  generateAccessToken,
} = require("../../config/jwt");
const { verifyGoogleToken } = require("../../config/google");
const { hashToken } = require("../../utils/token.util");
const { sessionResponse, clearSession, refreshCredential } = require("../../utils/webSession");
const {
  otpUnavailable,
  requestOTP,
  consumeOTP,
  matchesProof,
} = require("../../utils/otp.util");
const { buildFullAddress, geocodeAddress } = require("../../utils/geo.util");

function nativeRequestDigest(req) {
  if (req.webSession || req.headers?.origin !== undefined) return null;
  const id = req.headers?.["x-refresh-request-id"];
  if (id === undefined) return null;
  if (typeof id !== "string" || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id)) {
    return false;
  }
  return hashToken(id.toLowerCase());
}

async function activeReceipt(userId, previousDigest, requestDigest) {
  // Read both fields in one snapshot. A later rotation, logout or eviction
  // removes the successor from the active set even if its receipt remains.
  const row = await User.findById(userId).select("refreshTokens +refreshReceipts").lean();
  return row?.refreshReceipts?.find(receipt =>
    receipt.previousDigest === previousDigest && receipt.requestDigest === requestDigest &&
    receipt.expiresAt > new Date() && row.refreshTokens.includes(receipt.nextDigest)
  );
}

const generateTokenPair = async (user, currentToken, requestDigest) => {
  const payload = { userId: user._id, email: user.email };

  const accessToken = generateAccessToken(payload);
  const issuance = requestDigest ? { jti: randomUUID(), iat: Math.floor(Date.now() / 1000) } : undefined;
  const refreshToken = generateRefreshToken(payload, issuance);

  const digest = hashToken(refreshToken);
  if (user.isNew) {
    user.refreshTokens = [digest];
    await user.save();
  } else if (currentToken) {
    const previousDigest = hashToken(currentToken);
    const update = { $set: { "refreshTokens.$": digest } };
    if (requestDigest) {
      const receipt = {
        requestDigest, previousDigest, nextDigest: digest, ...issuance,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      };
      update.$push = { refreshReceipts: { $each: [receipt], $slice: -20 } };
    }
    const result = await User.updateOne(
      { _id: user._id, refreshTokens: previousDigest }, update
    );
    if (result.modifiedCount !== 1) {
      if (!requestDigest) return null;
      const receipt = await activeReceipt(user._id, previousDigest, requestDigest);
      if (!receipt) return null;
      const replacement = generateRefreshToken(payload, receipt);
      if (hashToken(replacement) !== receipt.nextDigest) return null;
      return { accessToken, refreshToken: replacement };
    }
  } else {
    const result = await User.updateOne(
      { _id: user._id },
      { $push: { refreshTokens: { $each: [digest], $slice: -5 } } }
    );
    if (result.matchedCount !== 1) throw new Error("Account unavailable.");
  }

  return { accessToken, refreshToken };
};

// ─── Send OTP ──────────────────────────────────────────────

const sendOtpHandler = async (req, res, next) => {
  try {
    if (otpUnavailable(res)) return;
    const { phone } = req.body;

    if (typeof phone !== "string" || !phone.trim()) {
      return res
        .status(400)
        .json({ success: false, error: "Phone number is required." });
    }

    await requestOTP("signup-phone", phone);

    res.json({
      success: true,
      message: "Mobile OTP sent successfully.",
    });
  } catch (error) {
    next(error);
  }
};

const sendEmailOtpHandler = async (req, res, next) => {
  try {
    if (otpUnavailable(res)) return;
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res
        .status(400)
        .json({ success: false, error: "Email is required." });
    }

    const existingUser = await User.findOne({ email: email.trim().toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: "Email already exists.",
      });
    }

    await requestOTP("signup-email", email);

    res.json({
      success: true,
      message: "Email OTP sent successfully.",
    });
  } catch (error) {
    next(error);
  }
};

const verifyPhoneOtpHandler = async (req, res, next) => {
  try {
    if (otpUnavailable(res)) return;
    const { phone, otp } = req.body;

    if (typeof phone !== "string" || !phone.trim() || typeof otp !== "string" || !otp) {
      return res
        .status(400)
        .json({ success: false, error: "Phone and OTP are required." });
    }

    const isValid = await consumeOTP("signup-phone", phone, otp);
    if (!isValid) {
      return res.status(400).json({ success: false, error: "Invalid OTP." });
    }

    const token = generateVerificationToken({ phone, purpose: "signup-phone" });
    res.json({
      success: true,
      message: "Phone verified.",
      token,
    });
  } catch (error) {
    next(error);
  }
};

const verifyEmailOtpHandler = async (req, res, next) => {
  try {
    if (otpUnavailable(res)) return;
    const { email, otp } = req.body;

    if (typeof email !== "string" || !email.trim() || typeof otp !== "string" || !otp) {
      return res
        .status(400)
        .json({ success: false, error: "Email and OTP are required." });
    }

    const isValid = await consumeOTP("signup-email", email, otp);
    if (!isValid) {
      return res.status(400).json({ success: false, error: "Invalid OTP." });
    }

    const token = generateVerificationToken({ email, purpose: "signup-email" });
    res.json({
      success: true,
      message: "Email verified.",
      token,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Signup ────────────────────────────────────────────────

const signup = async (req, res, next) => {
  try {
    if (otpUnavailable(res)) return;
    const {
      username,
      email,
      password,
      phone,
      phoneVerificationToken,
      emailVerificationToken,
      houseNumber,
      building,
      landmark,
      city,
      state,
      pincode,
      country,
    } = req.body;

    // Validate required fields
    if (
      !username ||
      !email ||
      !password ||
      !phone ||
      !phoneVerificationToken ||
      !emailVerificationToken ||
      !houseNumber ||
      !building ||
      !city ||
      !state ||
      !pincode
    ) {
      return res.status(400).json({
        success: false,
        error:
          "All fields including verification tokens are required.",
      });
    }

    // Verify tokens
    let decodedPhone, decodedEmail;
    try {
      decodedPhone = verifyVerificationToken(phoneVerificationToken);
      decodedEmail = verifyVerificationToken(emailVerificationToken);
    } catch (err) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid or expired verification tokens." });
    }

    if (!matchesProof(decodedPhone, "phone", phone)) {
      return res
        .status(400)
        .json({ success: false, error: "Phone number mismatch with verification token." });
    }

    if (!matchesProof(decodedEmail, "email", email)) {
      return res
        .status(400)
        .json({ success: false, error: "Email mismatch with verification token." });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      const field = existingUser.email === email ? "Email" : "Username";
      return res.status(409).json({
        success: false,
        error: `${field} already exists.`,
      }); 
    }

    // Construct location if coordinates provided
    const fullAddress = buildFullAddress({houseNumber, building, landmark, city, state, pincode, country})
    const location = await geocodeAddress(fullAddress)
    if (!location) {
      return res.status(400).json({
        success: false,
        error: "Invalid address.",
      });
    }

    // Create user
    const user = new User({
      username,
      email,
      password,
      phone,
      phoneVerified: true, // Trusted because token is verified
      emailVerified: true, // Trusted because token is verified
      houseNumber,
      building,
      landmark,
      city,
      state,
      pincode,
      country,
      location, // Will use default if undefined
    });

    const tokens = await generateTokenPair(user);

    res.status(201).json({
      success: true,
      message: "Account created successfully.",
      user: user.toJSON(),
      ...sessionResponse(req, res, tokens),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Login ─────────────────────────────────────────────────

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: "Email and password are required.",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password.",
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password.",
      });
    }

    const tokens = await generateTokenPair(user);

    res.json({
      success: true,
      message: "Login successful.",
      user: user.toJSON(),
      ...sessionResponse(req, res, tokens),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Google Auth ───────────────────────────────────────────

const googleAuth = async (req, res, next) => {
  try {
    const idToken = req.body?.idToken;

    if (typeof idToken !== "string" || !idToken.trim()) {
      return res.status(400).json({
        success: false,
        error: "Google ID token is required.",
      });
    }

    if (!env.GOOGLE_CLIENT_ID?.trim()) {
      return res.status(503).json({ success: false, error: "Google sign-in unavailable." });
    }

    let googleUser;
    try {
      googleUser = await verifyGoogleToken(idToken);
    } catch {
      return res.status(401).json({ success: false, error: "Invalid Google identity." });
    }

    // Only the Google subject identifies a linked account. Email alone
    // cannot authorize linking an existing password or Google account.
    let user = await User.findOne({ googleId: googleUser.googleId });
    if (!user) {
      if (await User.exists({ email: googleUser.email })) {
        return res.status(409).json({
          success: false,
          error: "Please use your existing sign-in method.",
        });
      }
      // Leave room for a separator and 12 random hex characters in the 30-character field.
      const stem = googleUser.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")
        .replace(/^_/, "").slice(0, 17).replace(/_$/, "") || "member";
      user = new User({
        username: stem + "_" + randomBytes(6).toString("hex"),
        email: googleUser.email,
        emailVerified: true,
        googleId: googleUser.googleId,
        profilePicture: googleUser.picture,
      });
    }

    const tokens = await generateTokenPair(user);

    res.json({
      success: true,
      message: "Google authentication successful.",
      user: user.toJSON(),
      ...sessionResponse(req, res, tokens),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Refresh Token ─────────────────────────────────────────

const refreshTokenHandler = async (req, res, next) => {
  try {
    const requestDigest = nativeRequestDigest(req);
    if (requestDigest === false) {
      return res.status(400).json({ success: false, error: "Invalid refresh request ID." });
    }
    const refreshToken = refreshCredential(req);

    if (!refreshToken) {
      return res.status(req.webSession ? 401 : 400).json({
        success: false,
        error: "Refresh token is required.",
      });
    }

    // Verify the refresh token
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({
        success: false,
        error: "Invalid or expired refresh token.",
      });
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: "User not found.",
      });
    }

    const tokens = await generateTokenPair(user, refreshToken, requestDigest);
    if (!tokens) {
      return res.status(401).json({
        success: false,
        error: "Invalid or expired refresh token.",
      });
    }

    res.json({
      success: true,
      ...sessionResponse(req, res, tokens),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Logout ────────────────────────────────────────────────

const logout = async (req, res, next) => {
  try {
    const requestDigest = nativeRequestDigest(req);
    if (requestDigest === false) {
      return res.status(400).json({ success: false, error: "Invalid refresh request ID." });
    }
    const refreshToken = refreshCredential(req);
    if (req.webSession) clearSession(res);

    if (!refreshToken) {
      return res.json({ success: true, message: "Logged out." });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      // Even if token is expired/invalid, still succeed logout
      return res.json({ success: true, message: "Logged out." });
    }

    const previousDigest = hashToken(refreshToken);
    const result = await User.updateOne(
      { _id: decoded.userId, refreshTokens: previousDigest },
      { $pull: { refreshTokens: previousDigest } }
    );
    if (requestDigest && result.matchedCount === 0) {
      const receipt = await activeReceipt(decoded.userId, previousDigest, requestDigest);
      if (receipt) {
        await User.updateOne(
          { _id: decoded.userId, refreshTokens: receipt.nextDigest },
          { $pull: { refreshTokens: receipt.nextDigest } }
        );
      }
    }

    res.json({ success: true, message: "Logged out successfully." });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendOtpHandler,
  sendEmailOtpHandler,
  verifyPhoneOtpHandler,
  verifyEmailOtpHandler,
  signup,
  login,
  googleAuth,
  refreshTokenHandler,
  logout,
};
