# AGENTS.md

## Architecture
- `public/` — Static frontend (published directly via `netlify.toml`, no build step). Includes `index.html`, `app.js`, `mcp.js`, `styles.css`, `lib.js`, `api.js`, `sharecodec.js`, and `data/catalog.json`.
- `netlify/server/index.mjs` — Hono-based Netlify Server handling `/api/*`, `/mcp`, and `/mcp/*` with `includedFiles: ['catalog.json']`.
- `netlify/server/catalog.json` — Bundled copy of the model catalog served by `GET /api/models` (augmented with `vision` flags).
- `netlify/server/lib/` — Modular backend components:
  - `catalog.mjs` — Loads `catalog.json` and computes `vision` capabilities per model.
  - `clients.mjs` — Module-scope zero-config Netlify AI Gateway SDK clients (`Anthropic`, `OpenAI`, `GoogleGenAI`, and Gateway-configured Gemini image client) plus unified error classification.
  - `chat.mjs` — NDJSON streaming chat engine and tool-calling loop (up to 10 steps) supporting Anthropic Messages (adaptive & budget thinking), OpenAI Responses API (reasoning summaries + encrypted reasoning state), Gemini (`generateContentStream` + thinking config + thought signatures), and OpenRouter/Meta (`chat.completions` with automatic fallback on unsupported tools/reasoning).
  - `tools.mjs` — Built-in tools: `web_search` (Gemini Google Search grounding with OpenRouter `perplexity/sonar` fallback), `fetch_webpage` (SSRF-safe HTML-to-text), `calculate` (BigInt-exact recursive-descent math parser), and `get_current_time` (Gregorian + Solar Hijri + days until Nowruz).
  - `calc.mjs` — Safe recursive-descent math evaluator supporting Persian/Arabic digits and BigInt integer arithmetic.
  - `ssrf.mjs` — Mandatory SSRF guard validating http/https, DNS resolution against private/loopback/link-local/CGNAT/IPv6 ranges, and manual redirect checking.
  - `mcp-client.mjs` — Streamable HTTP MCP JSON-RPC 2.0 client (JSON + SSE responses, 60s tool-list cache, same-origin in-process dispatch).
  - `mcp-server.mjs` — Internal `/mcp` and custom `/mcp/:id` Streamable HTTP MCP servers, custom tool runners (`template`, `http`, `prompt`), validation, and SHA-256 auth helpers.
  - `helpers.mjs` — Image generation (`POST /api/image` storing output in Netlify Blobs `generated` store), blob file serving (`GET /api/files/:key`), and fast AI helpers (`/api/title`, `/api/suggest`, `/api/enhance`).
- `db/schema.ts`, `db/index.ts`, `drizzle.config.ts` — Netlify Database schema (`custom_mcp_servers`, `shares`) and Drizzle ORM client. Migrations live in `netlify/database/migrations/`.

## Conventions
- Plain ESM JavaScript (`.mjs`) for server modules; TypeScript (`.ts`) for Drizzle schema/config.
- 2-space indent, no semicolons, Persian user-facing strings, RTL-first UI.
- Never hardcode or check for API keys — Netlify AI Gateway injects credentials at runtime.
- Never apply database migrations manually; only generate them with `npx drizzle-kit generate --name <name>`.
- Never run build or dev commands during agent runs; Netlify validates on deploy.
