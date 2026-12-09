const express = require("express");
const router = express.Router();
const { generateResponse } = require("../controllers/generateController");
const { requireAuth } = require("../middleware/authMiddleware");

router.post("/", requireAuth, generateResponse);

module.exports = router;
