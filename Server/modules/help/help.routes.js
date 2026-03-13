const express = require("express");
const router = express.Router();
const { getHelp, getAbout } = require("./help.controller");

// Public routes — no auth required
router.get("/", getHelp);
router.get("/about", getAbout);

module.exports = router;
