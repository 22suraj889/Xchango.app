const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true,
      trim: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [30, "Username cannot exceed 30 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },
    password: {
      type: String,
      minlength: [6, "Password must be at least 6 characters"],
      // Null for Google-auth-only users
    },
    phone: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "Phone number is required",
      ],
      trim: true,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    profilePicture: {
      type: String,
      default: "",
    },
    googleId: {
      type: String,
      default: null,
    },
    refreshTokens: {
      type: [String],
      default: [],
    },
    refreshReceipts: {
      type: [{
        _id: false,
        requestDigest: String,
        previousDigest: String,
        nextDigest: String,
        jti: String,
        iat: Number,
        expiresAt: Date,
      }],
      select: false,
      default: undefined,
    },
    // Address Fields
    houseNumber: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "House number is required",
      ],
    },
    building: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "Building/Apartment name is required",
      ],
    },
    landmark: {
      type: String,
    },
    city: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "City is required",
      ],
    },
    state: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "State is required",
      ],
    },
    pincode: {
      type: String,
      required: [
        function () {
          return !this.googleId;
        },
        "Pincode is required",
      ],
    },
    country: {
      type: String,
      default: "India",
    },

    // this location will be calculated first from the full address given by the user and it'll going to get stored
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0],
      },
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for geo queries
userSchema.index({ location: "2dsphere" });

// Hash password before saving (only if modified)
userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  } catch (error) {
    throw error;
  }
});

// Compare password instance method
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

// Remove sensitive fields from JSON output
userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  delete user.refreshTokens;
  delete user.refreshReceipts;
  delete user.__v;
  return user;
};

const User = mongoose.model("User", userSchema);

module.exports = User;
