// Exercises the /generate endpoint with MOCK_AI=true (no live Gemini key
// needed) and a mocked vector store, so retrieval results are deterministic
// instead of depending on whatever happens to be in backend/data/vectorDB.json
// on the machine running the tests.
process.env.JWT_SECRET = "test_secret";
process.env.MOCK_AI = "true";

let mockSearchResult = [];
jest.mock("../services/vectorDB", () => ({
  loadDB: jest.fn(),
  saveDB: jest.fn(),
  storeEmbedding: jest.fn(),
  searchEmbedding: jest.fn(() => mockSearchResult),
}));

const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../server");

function authHeader() {
  const token = jwt.sign({ id: "u1", email: "demo@example.com" }, process.env.JWT_SECRET, { expiresIn: "1h" });
  return `Bearer ${token}`;
}

beforeEach(() => {
  mockSearchResult = [];
});

describe("POST /generate", () => {
  it("rejects requests with no Authorization header", async () => {
    const res = await request(app).post("/generate").send({ skill: "explain", input: "hi" });
    expect(res.status).toBe(401);
  });

  it("rejects a malformed/invalid token", async () => {
    const res = await request(app)
      .post("/generate")
      .set("Authorization", "Bearer not-a-real-token")
      .send({ skill: "explain", input: "hi" });
    expect(res.status).toBe(401);
  });

  it("requires input", async () => {
    const res = await request(app)
      .post("/generate")
      .set("Authorization", authHeader())
      .send({ skill: "explain" });
    expect(res.status).toBe(400);
  });

  // Mirrors the frontend's SSE decoding (App.js: chunk.replace(/^data: /gm, "")).
  // Each mocked word is written as its own "data: <word>\n\n" frame, so after
  // stripping the "data: " prefixes, words end up newline- rather than
  // space-separated; collapse whitespace for readable substring assertions.
  function stripSSE(raw) {
    return raw.replace(/^data: /gm, "").replace(/\s+/g, " ");
  }

  it("streams a mocked SSE response for an authenticated request with no retrieved context", async () => {
    mockSearchResult = []; // nothing relevant retrieved

    const res = await request(app)
      .post("/generate")
      .set("Authorization", authHeader())
      .send({ skill: "explain", input: "What is a closure?" });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
    expect(res.text).toContain("data: ");

    const decoded = stripSSE(res.text);
    expect(decoded).toMatch(/Mock AI Response/);
    expect(decoded).toMatch(/No matching context/);
  });

  it("mentions grounded context when the vector store returns relevant chunks", async () => {
    mockSearchResult = ["The Eiffel Tower is in Paris, France."];

    const res = await request(app)
      .post("/generate")
      .set("Authorization", authHeader())
      .send({ skill: "explain", input: "Where is the Eiffel Tower?", documentId: "doc-1" });

    expect(res.status).toBe(200);
    expect(stripSSE(res.text)).toMatch(/cosine-similarity/);
  });
});
