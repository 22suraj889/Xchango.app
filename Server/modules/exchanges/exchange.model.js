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
    // Only new acceptances enqueue mail. Keep dispatch details out of API responses.
    acceptanceEmail: {
      select: false,
      type: new mongoose.Schema({
        state: { type: String, enum: ["queued", "sending", "retry", "sent", "failed", "skipped"] },
        attempts: Number,
        nextAt: Date,
        expiresAt: Date,
      }, { _id: false }),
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
exchangeSchema.index({ "acceptanceEmail.nextAt": 1 }, { sparse: true });

const Exchange = mongoose.model("Exchange", exchangeSchema);

module.exports = Exchange;
