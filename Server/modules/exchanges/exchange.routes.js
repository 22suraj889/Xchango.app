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

// All exchange routes require authentication
router.use(auth);

router.post("/request", createRequest);
router.post("/accept", acceptRequest);
router.post("/delete", deleteRequest);
router.get("/active", getActiveExchanges);
router.get("/history", getExchangeHistory);

module.exports = router;
