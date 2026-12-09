# AI Code Assistant

A full-stack AI chat assistant with document-grounded answers (RAG) and
JWT-based auth. You log in, optionally upload a `.txt`/`.pdf` document, and
ask questions — the backend retrieves the most relevant chunks of that
document and streams a Gemini-generated answer back into the chat in
real time.

This is a portfolio/demo project. It is functional end-to-end, but several
pieces are intentionally simplified for a project of this size — see
[Honest limitations](#honest-limitations) before judging it as production-ready.

## What it does

- **Chat UI** with multiple conversations, markdown + syntax-highlighted
  code rendering, and a "skill" selector (code review / debug / explain)
  that changes the system prompt.
- **Auth**: register/login issues a JWT; the chat and upload endpoints
  require it.
- **File upload + RAG**: upload a `.txt` or `.pdf`, the backend extracts
  the text, splits it into chunks, embeds each chunk, and stores the
  vectors. Each question is embedded and compared against those vectors
  (cosine similarity) to pull the top-k most relevant chunks, which get
  injected into the prompt sent to Gemini.
- **Streaming responses**: the backend streams Gemini's output as
  Server-Sent-Events; the frontend reads the response body incrementally
  and renders it as it arrives, instead of waiting for the full answer.

## Architecture

```
frontend/ (React 19 + Tailwind)
  AuthPage          -> POST /auth/register, /auth/login
  App                -> POST /upload (multipart file)
                      -> POST /generate (SSE stream, reads via res.body.getReader())

backend/ (Express)
  routes/authRoute.js        /auth/register, /auth/login
  routes/uploadRoute.js      /upload        (JWT-protected)
  routes/generateRoute.js    /generate      (JWT-protected)

  controllers/authController.js      bcrypt hash + JWT issue/verify
  controllers/uploadController.js    extract -> chunk -> embed -> store
  controllers/generateController.js  embed query -> retrieve -> prompt -> stream

  services/pdfService.js       pdf-parse text extraction
  services/chunkService.js     naive sentence-based chunking (~500 chars/chunk)
  services/embeddingService.js Gemini text-embedding-004 (or MOCK_AI)
  services/aiService.js        Gemini gemini-2.5-flash, streaming + non-streaming (or MOCK_AI)
  services/vectorDB.js         in-memory vector store, persisted to backend/data/vectorDB.json,
                                cosine-similarity top-k search scoped by documentId

  middleware/authMiddleware.js  verifies "Authorization: Bearer <JWT>"
  utils/userStore.js             JSON-file "database" (backend/data/users.json)
```

### Request flow

1. `POST /auth/register` / `POST /auth/login` — bcrypt-hashed passwords in
   `backend/data/users.json`; login returns a JWT signed with `JWT_SECRET`.
2. `POST /upload` (JWT required) — accepts a `.txt`/`.pdf` file, extracts
   its text, chunks it, embeds each chunk, stores `{ text, embedding,
   documentId, documentName }` in the vector store, and returns the
   generated `documentId` to the frontend.
3. The frontend remembers that `documentId` for the current chat and sends
   it along with every subsequent question in that chat.
4. `POST /generate` (JWT required) — embeds the incoming question, runs
   cosine-similarity search scoped to that `documentId` to pull the top 3
   chunks, builds a prompt (skill instructions + conversation history +
   retrieved context + the question), and streams Gemini's response back
   as `data: <chunk>\n\n` SSE lines. The frontend's `fetch` +
   `ReadableStream` reader decodes these incrementally into the chat bubble.

## Tech stack

- **Frontend**: React 19, Tailwind CSS, react-markdown, react-syntax-highlighter
- **Backend**: Node.js, Express 5
- **AI**: Google Gemini (`gemini-2.5-flash` for chat, `text-embedding-004`
  for embeddings) via `@google/generative-ai`
- **Auth**: bcryptjs + jsonwebtoken, JSON-file user store
- **File handling**: multer (upload), pdf-parse (PDF text extraction)

## Running it locally

### 1. Backend

```bash
npm install            # installs backend deps (root package.json)
cp .env.example .env   # fill in GEMINI_API_KEY and JWT_SECRET
npm start               # node backend/server.js, listens on PORT (default 3000)
```

See `.env.example` for every environment variable the backend reads.

**No Gemini API key?** Set `MOCK_AI=true` in `.env`. Every Gemini call
(embeddings and chat generation/streaming) is replaced with a deterministic
local mock, so you can exercise the full upload -> chunk -> embed ->
retrieve -> stream pipeline without any external API key or network
access. This is meant for local development/demoing only, not for judging
answer quality.

### 2. Frontend

```bash
cd frontend
npm install
PORT=3001 npm start     # CRA also defaults to 3000, which the backend owns
```

The frontend's fetch calls to `/auth`, `/upload`, and `/generate` are
hardcoded to `http://localhost:3000` (see `frontend/src/App.js` and
`frontend/src/pages/AuthPage.js`) — keep the backend on port 3000, or
update those URLs if you change it.

### 3. Try it

1. Open the frontend, register an account, log in.
2. Click the paperclip, attach a small `.txt`/`.pdf`, type a question
   about its content, hit send.
3. Toggle "Gemini AI" on in the sidebar to use the real
   (or mocked, under `MOCK_AI=true`) streaming pipeline instead of the
   local non-API mock mode.

## Honest limitations

This is a demo project, not a production system. Specifically:

- **Storage**: users and the vector store are flat JSON files
  (`backend/data/users.json`, `backend/data/vectorDB.json`), not a real
  database. Fine for a demo, not for concurrent/multi-instance use.
- **Retrieval quality**: chunking is a naive sentence-length splitter, and
  under `MOCK_AI=true` the "embedding" is a crude bag-of-characters
  vector, not a real semantic embedding — good enough to prove the
  retrieval pipeline wires together correctly, not to judge answer
  relevance. With a real `GEMINI_API_KEY`, embeddings are real.
- **Auth** is JWT + bcrypt with no refresh tokens, rate limiting, email
  verification, or password reset — adequate for a demo, not for a real
  user base.
- **No persistent chat history on the server** — chats live in the
  browser's `localStorage` only.
- Known rough edges carried over intentionally (documented, not hidden):
  CRA's dev server and the backend both default to port 3000, so you have
  to move one of them.

## Tests / CI

- `npm test` (root) runs Jest + Supertest backend tests for `/auth` and
  `/generate`, with Gemini calls mocked so no API key is needed in CI.
- `.github/workflows/ci.yml` runs those backend tests and the frontend
  production build on every push.
