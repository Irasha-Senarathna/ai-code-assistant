const fs = require("fs");
const path = require("path");

let db = []; // In-memory vector store, persisted to data/vectorDB.json

const DATA_PATH = path.join(__dirname, "../data/vectorDB.json");

// Save database to file
function saveDB() {
  try {
    if (!fs.existsSync(path.dirname(DATA_PATH))) {
      fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
    }
    fs.writeFileSync(DATA_PATH, JSON.stringify(db));
  } catch (error) {
    console.error("Failed to save Vector DB:", error);
  }
}

// Load database from file
function loadDB() {
  if (fs.existsSync(DATA_PATH)) {
    try {
      db = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));
      console.log(`Loaded ${db.length} embedded chunks from disk.`);
    } catch (error) {
      console.error("Failed to load Vector DB:", error);
    }
  }
}

// Store a chunk + its embedding, scoped to a documentId (the id returned by /upload).
function storeEmbedding(text, embedding, documentId = "default", documentName = "default") {
  db.push({ text, embedding, documentId, documentName });
}

// Cosine similarity between two equal-length vectors.
function cosineSimilarity(a, b) {
  let dot = 0.0;
  let normA = 0.0;
  let normB = 0.0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Retrieve the top-N most similar chunks for a query embedding.
// If documentId is provided, retrieval is scoped to that document only
// (falls back to the full store if that document has no indexed chunks).
function searchEmbedding(queryEmbedding, topN = 3, documentId = null) {
  let pool = db;
  if (documentId) {
    const scoped = db.filter((item) => item.documentId === documentId);
    if (scoped.length > 0) pool = scoped;
  }

  const results = pool.map((item) => ({
    text: item.text,
    score: cosineSimilarity(queryEmbedding, item.embedding),
  }));

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .filter((r) => r.score > 0)
    .map((r) => r.text);
}

module.exports = { storeEmbedding, searchEmbedding, saveDB, loadDB };
