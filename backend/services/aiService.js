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

// Non-streaming call, kept for callers that just want the full text.
async function callGemini(prompt, retries = 3, delayMs = 1000) {
  if (MOCK_AI) return mockFullText(prompt);

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const model = getClient().getGenerativeModel({ model: "gemini-2.5-flash" });
      const result = await model.generateContent(prompt);
      return result.response.text();
    } catch (error) {
      if (attempt === retries) {
        throw new Error(`Gemini failed after ${retries} attempts: ${error.message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

// Streaming call. Returns an async generator of plain-text chunks so the
// controller doesn't need to know whether it's talking to the real Gemini
// streaming API or the MOCK_AI fallback.
async function* streamGemini(prompt) {
  if (MOCK_AI) {
    yield* mockStreamChunks(prompt);
    return;
  }

  const model = getClient().getGenerativeModel({ model: "gemini-2.5-flash" });
  const result = await model.generateContentStream(prompt);

  for await (const chunk of result.stream) {
    const text = chunk.text();
    if (text) yield text;
  }
}

// ---------- MOCK_AI helpers ----------
// Used when MOCK_AI=true so the full RAG + streaming flow can be verified
// end-to-end without a live GEMINI_API_KEY. Pulls the "User Request" line
// out of the assembled prompt so the mock reply is at least contextual.
function extractUserRequest(prompt) {
  const marker = "User Request:";
  const idx = prompt.lastIndexOf(marker);
  if (idx === -1) return prompt.slice(-200);
  return prompt.slice(idx + marker.length).trim();
}

function buildMockText(prompt) {
  const userRequest = extractUserRequest(prompt);
  const hasContext = !prompt.includes("No relevant context found.");

  return [
    "## Mock AI Response",
    "",
    `_MOCK_AI=true — this is a deterministic stand-in for Gemini, no API key was called._`,
    "",
    `**You asked:** ${userRequest}`,
    "",
    hasContext
      ? "I found relevant context retrieved via cosine-similarity search and used it to ground this answer."
      : "No matching context was retrieved for this question, so this is a general response.",
  ].join("\n");
}

function mockFullText(prompt) {
  return buildMockText(prompt);
}

async function* mockStreamChunks(prompt) {
  const text = buildMockText(prompt);
  const words = text.split(" ");
  for (const word of words) {
    await new Promise((resolve) => setTimeout(resolve, 15));
    yield word + " ";
  }
}

module.exports = {
  callGemini,
  streamGemini,
};
