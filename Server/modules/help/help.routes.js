const express = require("express");
const router = express.Router();
const { getHelp, getAbout } = require("./help.controller");

// Public. No parameters. Returns help and support contacts. Disallowed origins receive 403.
router.get("/", getHelp);

// Public. No parameters. Returns about information including app name and version. Disallowed origins receive 403.
router.get("/about", getAbout);

module.exports = router;
