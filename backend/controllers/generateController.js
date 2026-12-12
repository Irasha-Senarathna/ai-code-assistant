const { getSkillPrompt } = require("../services/skillService");
const { streamGemini } = require("../services/aiService");
const { getEmbedding } = require("../services/embeddingService");
const { searchEmbedding } = require("../services/vectorDB");

const generateResponse = async (req, res) => {
  try {
    const { skill, input, history, documentId } = req.body;

    if (!input) {
      return res.status(400).json({ error: "Input required" });
    }

    const skillText = getSkillPrompt(skill || "explain");

    // RAG retrieval: embed the question, pull the top-k most similar chunks
    // (scoped to the uploaded document, if one is attached to this chat).
    let context = "No relevant context found.";
    try {
      const queryEmbedding = await getEmbedding(input);
      const relevantChunks = searchEmbedding(queryEmbedding, 3, documentId || null);
      if (relevantChunks.length > 0) {
        context = relevantChunks.join("\n\n");
      }
    } catch (embedErr) {
      console.error("Retrieval step failed (continuing without context):", embedErr.message);
    }

    const finalPrompt = [
      skillText,
      "",
      "Answer using the knowledge context below when it's relevant to the user's request.",
      "If the context doesn't help, answer from general knowledge instead.",
      "",
      "Conversation History:",
      history || "No previous history.",
      "",
      "Knowledge Context:",
      context,
      "",
      "User Request:",
      input,
    ].join("\n");

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    if (typeof res.flushHeaders === "function") res.flushHeaders();

    try {
      for await (const chunk of streamGemini(finalPrompt)) {
        // JSON-encode the payload so chunk-internal newlines/spaces survive
        // SSE framing intact — each "data: " line is one JSON string, and
        // the blank line after it only ever means "event boundary", never
        // "paragraph break" in the reconstructed text.
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      }
    } catch (streamErr) {
      console.error("Gemini stream failed:", streamErr.message);
      res.write(`data: ${JSON.stringify(`\n\n## Error\nThe AI service is currently unavailable: ${streamErr.message}`)}\n\n`);
    }

    res.end();
  } catch (error) {
    console.error("Error in generateResponse:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    } else {
      res.end();
    }
  }
};

module.exports = { generateResponse };
