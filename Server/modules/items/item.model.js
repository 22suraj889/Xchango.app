const mongoose = require("mongoose");
const { indexOperations } = require("../../utils/operation");

const itemSchema = new mongoose.Schema(
  {
    operationHash: { type: String, immutable: true, select: false },
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
      maxlength: [100, "Item name cannot exceed 100 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters"],
      default: "",
    },
    worth: {
      type: Number,
      min: [0, "Worth cannot be negative"],
      default: 0,
    },
    images: {
      type: [String],
      validate: {
        validator: (v) => v.length >= 1,
        message: "At least one image is required",
      },
    },

    // ─── Granular Address Fields ──────────────────────────────
    houseNumber: {
      type: String,
      trim: true,
      default: "",
    },
    building: {
      type: String,
      trim: true,
      default: "",
    },
    landmark: {
      type: String,
      trim: true,
      default: "",
    },
    city: {
      type: String,
      required: [true, "City is required"],
      trim: true,
    },
    state: {
      type: String,
      required: [true, "State is required"],
      trim: true,
    },
    pincode: {
      type: String,
      required: [true, "Pincode is required"],
      trim: true,
    },

    // Computed full address string (for display / geo queries)
    address: {
      type: String,
      trim: true,
      default: "",
    },

    // ─── Contact ─────────────────────────────────────────────
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },

    // ─── Geo Location ────────────────────────────────────────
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

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["AVAILABLE", "PENDING", "EXCHANGED"],
      default: "AVAILABLE",
    },
    pendingExchange: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exchange",
      select: false,
    },
    isForExchange: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for geo-location queries
itemSchema.index({ location: "2dsphere" });

// Index for filtering by status and owner
itemSchema.index({ status: 1 });
itemSchema.index({ owner: 1 });
indexOperations(itemSchema, "owner");

const Item = mongoose.model("Item", itemSchema);

module.exports = Item;
