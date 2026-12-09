const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { extractTextFromPDF } = require("../services/pdfService");
const { chunkText } = require("../services/chunkService");
const { getEmbedding } = require("../services/embeddingService");
const { storeEmbedding, saveDB } = require("../services/vectorDB");

const processPDF = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const filePath = req.file.path;
    const documentName = req.file.originalname;
    const ext = path.extname(documentName).toLowerCase();

    let text;
    try {
      text = ext === ".pdf"
        ? await extractTextFromPDF(filePath)
        : fs.readFileSync(filePath, "utf-8");
    } finally {
      // Clean up the temp upload regardless of extraction outcome.
      fs.unlink(filePath, () => {});
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "Could not extract any text from the uploaded file" });
    }

    const documentId = crypto.randomUUID();
    const chunks = chunkText(text);

    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      const embedding = await getEmbedding(chunk);
      storeEmbedding(chunk, embedding, documentId, documentName);
    }

    saveDB();

    res.json({
      message: "File processed and indexed for retrieval",
      documentId,
      documentName,
      chunks: chunks.length,
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: "File processing failed: " + err.message });
  }
};

module.exports = { processPDF };
