const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { loadDB } = require("./services/vectorDB");

const authRoute = require("./routes/authRoute");
const generateRoute = require("./routes/generateRoute");
const uploadRoute = require("./routes/uploadRoute");

const app = express();

app.use(cors());
app.use(express.json());

// Load the (file-backed, in-memory) vector store from disk if it exists.
loadDB();

app.get("/", (req, res) => {
  res.send("AI Code Assistant backend is running");
});

app.use("/auth", authRoute);
app.use("/generate", generateRoute);
app.use("/upload", uploadRoute);

// Catch-all error handler so unexpected errors come back as JSON, not an
// Express HTML stack trace page.
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

const PORT = process.env.PORT || 3000;

if (process.env.MOCK_AI === "true") {
  console.log("MOCK_AI=true — Gemini calls (embeddings + generation) are mocked, no API key required.");
}

// Only bind a real listener when this file is run directly (node backend/server.js).
// Tests `require("../server")` to get the Express app for supertest without
// starting a real server / binding a port.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
