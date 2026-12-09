const express = require("express");
const multer = require("multer");
const path = require("path");
const { processPDF } = require("../controllers/uploadController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

const ALLOWED_EXTENSIONS = new Set([".txt", ".pdf"]);

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error("Only .txt and .pdf files are supported"));
    }
    cb(null, true);
  },
});

router.post("/", requireAuth, (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "File upload failed" });
    }
    next();
  });
}, processPDF);

module.exports = router;
