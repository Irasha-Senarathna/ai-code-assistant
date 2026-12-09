const { GoogleGenerativeAI } = require("@google/generative-ai");

const MOCK_AI = process.env.MOCK_AI === "true";

let genAI = null;
function getClient() {
  if (!genAI) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not set (and MOCK_AI is not 'true').");
    }
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return genAI;
}

const MOCK_DIM = 32;

// Deterministic, cheap "embedding" used when MOCK_AI=true, so the whole
// upload -> chunk -> embed -> store -> retrieve pipeline can be exercised
// without a live Gemini key. It's a normalized bag-of-characters vector:
// not semantically meaningful, but similar text reliably produces similar
// vectors, which is enough to prove the cosine-similarity retrieval works.
function mockEmbedding(text) {
  const vec = new Array(MOCK_DIM).fill(0);
  const normalized = String(text).toLowerCase();
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    vec[code % MOCK_DIM] += 1;
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

// Convert text -> embedding vector.
async function getEmbedding(text) {
  if (MOCK_AI) return mockEmbedding(text);

  const model = getClient().getGenerativeModel({ model: "text-embedding-004" });
  const result = await model.embedContent(text);
  return result.embedding.values;
}

module.exports = { getEmbedding, mockEmbedding };
