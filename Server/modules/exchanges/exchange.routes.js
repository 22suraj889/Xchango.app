const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  createRequest,
  acceptRequest,
  deleteRequest,
  getActiveExchanges,
  getExchangeHistory,
} = require("./exchange.controller");

// All exchange routes return 401 for a missing, invalid or expired access token.
router.use(auth);

// Offer your offeredItemId for another owner's requestedItemId. Returns the reserved exchange (201).
// Unavailable or unlisted items return 400, someone else's offer 403 and missing items 404.
router.post("/request", createRequest);

// Only the requested item's owner may accept by exchangeId. Returns the exchange and chatId after
// removing both listings. Stale requests return 400, non-owners 403 and missing exchanges 404.
router.post("/accept", acceptRequest);

// Either party may cancel by exchangeId. Confirms cancellation and releases pending reservations.
// Closed requests return 400, outsiders 403 and missing exchanges 404.
router.post("/delete", deleteRequest);

// No filters needed. Returns the caller's pending exchanges as owner or requester, newest first.
router.get("/active", getActiveExchanges);

// No filters needed. Returns the caller's accepted or deleted exchanges updated in the last seven days.
// Use requestedItemName and offeredItemName when removed listings no longer populate.
router.get("/history", getExchangeHistory);

module.exports = router;
