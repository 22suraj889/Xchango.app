const User = require("../auth/auth.model");
const {
  generateOTP,
  storeOTP,
  verifyOTP,
  sendEmailOTP,
} = require("../../utils/otp.util");
const { buildFullAddress, geocodeAddress } = require("../../utils/geo.util");

// ─── Get Profile ───────────────────────────────────────────

const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    res.json({
      success: true,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Update Username ───────────────────────────────────────

const updateUsername = async (req, res, next) => {
  try {
    const { username } = req.body;

    if (!username || username.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: "Username must be at least 3 characters.",
      });
    }

    // Check if username is taken
    const existing = await User.findOne({
      username,
      _id: { $ne: req.user.userId },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        error: "Username already taken.",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { username: username.trim() },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: "Username updated successfully.",
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Send Email Update OTP ─────────────────────────────────

const sendEmailUpdateOtp = async (req, res, next) => {
  try {
    const { newEmail } = req.body;

    if (!newEmail) {
      return res.status(400).json({
        success: false,
        error: "New email is required.",
      });
    }

    // Check if email is already in use
    const existing = await User.findOne({
      email: newEmail.toLowerCase(),
      _id: { $ne: req.user.userId },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        error: "Email already in use.",
      });
    }

    const code = generateOTP();
    storeOTP(newEmail.toLowerCase(), code);
    await sendEmailOTP(newEmail, code);

    res.json({
      success: true,
      message: "OTP sent to new email.",
    });
  } catch (error) {
    next(error);
  }
};

// ─── Update Email ──────────────────────────────────────────

const updateEmail = async (req, res, next) => {
  try {
    const { newEmail, otp } = req.body;

    if (!newEmail || !otp) {
      return res.status(400).json({
        success: false,
        error: "New email and OTP are required.",
      });
    }

    // Verify OTP
    const otpValid = verifyOTP(newEmail.toLowerCase(), otp);
    if (!otpValid) {
      return res.status(400).json({
        success: false,
        error: "Invalid or expired OTP.",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { email: newEmail.toLowerCase() },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: "Email updated successfully.",
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Complete Profile (Google users) ────────────────────────

const completeProfile = async (req, res, next) => {
  try {
    const { houseNumber, building, landmark, city, state, pincode, country } = req.body;

    if (!houseNumber || !building || !city || !state || !pincode) {
      return res.status(400).json({
        success: false,
        error: "House number, building, city, state, and pincode are required.",
      });
    }

    const fullAddress = buildFullAddress({ houseNumber, building, landmark, city, state, pincode, country });
    const location = await geocodeAddress(fullAddress);

    if (!location) {
      return res.status(400).json({
        success: false,
        error: "Could not geocode address. Please check your address.",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      {
        houseNumber,
        building,
        landmark: landmark || "",
        city,
        state,
        pincode,
        country: country || "India",
        location: {
          type: "Point",
          coordinates: location.coordinates,
        },
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    res.json({
      success: true,
      message: "Profile completed successfully.",
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  updateUsername,
  sendEmailUpdateOtp,
  updateEmail,
  completeProfile,
};
