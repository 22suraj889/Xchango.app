const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  getItems,
  getMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
} = require("./item.controller");

// Public. Query by page, limit (default 20, max 50) and optional excludeOwner for listings and pagination.
// Pass lat, lng and maxDistance (km) together for nearby items. Invalid location filters return 400.
router.get("/", getItems);

// Keep /mine before /:id. Only the authenticated owner gets full items including private address fields.
// Query page and limit (default and max 50) for non-exchanged items and pagination. Invalid sessions return 401.
router.get("/mine", auth, getMyItems);

// Public. Look up id for a listing without phone, street address or coordinates.
// Missing, unlisted or exchanged items return 404.
router.get("/:id", getItemById);

// Signed-in users supply name, images, phone, city, state and pincode. Returns the created item (201).
// Use a fresh operationId (UUID v4) per submission. While the listing exists,
// the same owner and ID return that listing for the original payload, or 409
// for different content. Only /mine exposes the ID for checking lost replies.
// Missing fields or an empty image list return 400. Oversized payloads return 413.
router.post("/", auth, createItem);

// Owners can change listing, image, contact or location fields by id and receive the updated item.
// Address components trigger geocoding (400 on failure). Non-owners get 403 and missing items return 404.
router.put("/:id", auth, updateItem);

// Delete by id and confirm removal to the owner. Non-owners get 403 and missing items return 404.
router.delete("/:id", auth, deleteItem);

module.exports = router;
