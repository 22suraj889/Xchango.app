const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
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
      required: [true, "Item worth/price is required"],
      min: [0, "Worth cannot be negative"],
    },
    images: {
      type: [String],
      default: [],
    },
    address: {
      type: String,
      required: [true, "Address is required"],
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: [true, "Location coordinates are required"],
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

const Item = mongoose.model("Item", itemSchema);

module.exports = Item;
