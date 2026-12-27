const User = require("./auth.model");
const {
  generateRefreshToken,
  verifyRefreshToken,
  generateVerificationToken,
  verifyVerificationToken,
  generateAccessToken,
} = require("../../config/jwt");
const { verifyGoogleToken } = require("../../config/google");
const { hashToken, compareToken } = require("../../utils/token.util");
const {
  generateOTP,
  storeOTP,
  verifyOTP,
  sendOTP,
  sendEmailOTP,
} = require("../../utils/otp.util");
const { buildFullAddress, geocodeAddress } = require("../../utils/geo.util");

/**
 * Helper: generate token pair and store hashed refresh token on user.
 */
const generateTokenPair = async (user) => {
  const payload = { userId: user._id, email: user.email };

  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  // Hash and store the refresh token
  const hashedRefresh = await hashToken(refreshToken);
  user.refreshTokens.push(hashedRefresh);

  // Keep max 5 refresh tokens (oldest removed first)
  if (user.refreshTokens.length > 5) {
    user.refreshTokens = user.refreshTokens.slice(-5);
  }

  await user.save();

  return { accessToken, refreshToken };
};

// ─── Send OTP ──────────────────────────────────────────────

const sendOtpHandler = async (req, res, next) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res
        .status(400)
        .json({ success: false, error: "Phone number is required." });
    }

    const code = generateOTP();
    storeOTP(phone, code);
    await sendOTP(phone, code);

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
    const { email } = req.body;

    if (!email) {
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

    const code = generateOTP();
    storeOTP(email, code);
    await sendEmailOTP(email, code);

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
    const { phone, otp } = req.body;

    if (!phone || !otp) {
      return res
        .status(400)
        .json({ success: false, error: "Phone and OTP are required." });
    }

    const isValid = verifyOTP(phone, otp);
    if (!isValid) {
      return res.status(400).json({ success: false, error: "Invalid OTP." });
    }

    const token = generateVerificationToken({ phone });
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
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res
        .status(400)
        .json({ success: false, error: "Email and OTP are required." });
    }

    const isValid = verifyOTP(email, otp);
    if (!isValid) {
      return res.status(400).json({ success: false, error: "Invalid OTP." });
    }

    const token = generateVerificationToken({ email });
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

    if (decodedPhone.phone !== phone) {
      return res
        .status(400)
        .json({ success: false, error: "Phone number mismatch with verification token." });
    }

    if (decodedEmail.email !== email) {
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
    console.log("Full address: ", fullAddress);
    const location = await geocodeAddress(fullAddress)
    console.log("Full address: ", fullAddress);
    console.log("Location controller: ", location);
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
      ...tokens,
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
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Google Auth ───────────────────────────────────────────

const googleAuth = async (req, res, next) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        error: "Google ID token is required.",
      });
    }

    const googleUser = await verifyGoogleToken(idToken);

    // Find existing user by googleId or email
    let user = await User.findOne({
      $or: [{ googleId: googleUser.googleId }, { email: googleUser.email }],
    });

    if (user) {
      // Link Google ID if not already linked
      if (!user.googleId) {
        user.googleId = googleUser.googleId;
        if (!user.profilePicture && googleUser.picture) {
          user.profilePicture = googleUser.picture;
        }
        await user.save();
      }
    } else {
      // Create new user
      user = new User({
        username: googleUser.name.replace(/\s+/g, "_").toLowerCase() +
          "_" +
          Math.floor(Math.random() * 1000),
        email: googleUser.email,
        googleId: googleUser.googleId,
        profilePicture: googleUser.picture,
      });
      await user.save();
    }

    const tokens = await generateTokenPair(user);

    res.json({
      success: true,
      message: "Google authentication successful.",
      user: user.toJSON(),
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Refresh Token ─────────────────────────────────────────

const refreshTokenHandler = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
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

    // Find and validate the stored refresh token
    let tokenIndex = -1;
    for (let i = 0; i < user.refreshTokens.length; i++) {
      const isMatch = await compareToken(refreshToken, user.refreshTokens[i]);
      if (isMatch) {
        tokenIndex = i;
        break;
      }
    }

    if (tokenIndex === -1) {
      // Token reuse detected — possible theft. Clear all tokens.
      user.refreshTokens = [];
      await user.save();
      return res.status(401).json({
        success: false,
        error: "Refresh token reuse detected. All sessions revoked.",
      });
    }

    // Remove the used refresh token (rotation)
    user.refreshTokens.splice(tokenIndex, 1);

    // Generate new token pair
    const tokens = await generateTokenPair(user);

    res.json({
      success: true,
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Logout ────────────────────────────────────────────────

const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.json({ success: true, message: "Logged out." });
    }

    // Decode without verifying (token might be expired)
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      // Even if token is expired/invalid, still succeed logout
      return res.json({ success: true, message: "Logged out." });
    }

    const user = await User.findById(decoded.userId);
    if (user) {
      // Find and remove the refresh token
      const updatedTokens = [];
      for (const hashedToken of user.refreshTokens) {
        const isMatch = await compareToken(refreshToken, hashedToken);
        if (!isMatch) {
          updatedTokens.push(hashedToken);
        }
      }
      user.refreshTokens = updatedTokens;
      await user.save();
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
