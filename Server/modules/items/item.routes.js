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

// Public routes
router.get("/", getItems);

// Protected routes — put /mine BEFORE /:id so it doesn't get caught as an ID
router.get("/mine", auth, getMyItems);
router.get("/:id", getItemById);

router.post("/", auth, createItem);
router.put("/:id", auth, updateItem);
router.delete("/:id", auth, deleteItem);

module.exports = router;
