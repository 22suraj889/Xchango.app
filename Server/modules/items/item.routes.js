const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/auth.middleware");
const {
  getItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
} = require("./item.controller");

// Public routes
router.get("/", getItems);
router.get("/:id", getItemById);

// Protected routes
router.post("/", auth, createItem);
router.put("/:id", auth, updateItem);
router.delete("/:id", auth, deleteItem);

module.exports = router;
