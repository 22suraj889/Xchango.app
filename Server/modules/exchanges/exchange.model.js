const mongoose = require("mongoose");

const exchangeSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    requestedItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
    },
    offeredItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
    },
    requestedItemName: {
      type: String,
      default: "",
    },
    offeredItemName: {
      type: String,
      default: "",
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "DELETED"],
      default: "PENDING",
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for queries
exchangeSchema.index({ owner: 1, status: 1 });
exchangeSchema.index({ requester: 1, status: 1 });
exchangeSchema.index({ createdAt: 1 });

const Exchange = mongoose.model("Exchange", exchangeSchema);

module.exports = Exchange;
