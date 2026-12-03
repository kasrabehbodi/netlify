## Backend spec — «مدل‌خانه» (Modelkhaneh)

A Persian (RTL) multi-model AI chat app. The frontend is static vanilla JS in `/opt/build/repo/public/` (do NOT edit it).
The original backend source is lost; you rebuild it as a **Netlify Server** in `/opt/build/repo/netlify/server/index.mjs`
(plain JS ESM, can be split into modules under `netlify/server/lib/*.mjs`). Use **Hono** for routing (export the Hono app as default, see netlify-server skill).
Server config `path: ["/api/*", "/mcp", "/mcp/*"]`. Static files are in `public/` (netlify.toml already has `publish = "public"` — keep the existing redirect).

Read before coding: `/opt/buildhome/.claude/skills/netlify-server/SKILL.md`, `/opt/buildhome/.claude/skills/netlify-database/SKILL.md`,
`/opt/buildhome/.claude/skills/netlify-blobs/SKILL.md`, `/opt/buildhome/.claude/skills/netlify-ai-gateway/SKILL.md`, and the `claude-api` skill (via Skill tool) for exact Anthropic thinking/effort params.
Do NOT run builds, tsc, netlify dev, or tests. `npm install <pkgs>` is fine (and required to create package-lock). `drizzle-kit generate` is fine (follow the database skill).
Never print env var values.

## AI Gateway facts (verified from docs)
- SDKs with default constructors: `new Anthropic()`, `new OpenAI()`, `new GoogleGenAI({})`.
- **OpenRouter models** (ids with a `/`, e.g. `x-ai/grok-4.5`, and `~` aliases) are called through the **OpenAI SDK chat.completions** with the OpenRouter model id directly — no extra config. (Alternatively `${process.env.OPENROUTER_BASE_URL}/chat/completions` with `Authorization: Bearer ${OPENROUTER_API_KEY}` — no /v1. Prefer OpenAI SDK; if you implement REST fallback, fine.)
- **Meta `muse-*` models**: call via OpenAI SDK chat.completions too.
- OpenAI models (`gpt-*`, `o3`, `chat-latest`): use the **Responses API** (`openai.responses.create({stream:true})`) so reasoning summaries work: `reasoning: {effort, summary:'auto'}`. If the request fails with an error mentioning summary / organization verification, retry once without `summary` and emit notice `no_summary`. Models without `thinking` (gpt-4.1, gpt-4o…) → no reasoning param; temperature allowed only when catalog says `temperature:true`.
- Gemini chat: `@google/genai` `generateContentStream`, `config.thinkingConfig`: style `gemini-level` → `{thinkingLevel: level, includeThoughts:true}`; style `gemini-budget` → thinkingBudget auto=-1, none=0, low=1024, medium=8192, high=24576 (+includeThoughts when not none). Thought parts have `part.thought === true` → emit as thinking.
- Image generation with Gemini: construct `new GoogleGenAI({ apiKey: process.env.NETLIFY_AI_GATEWAY_KEY, httpOptions: { baseUrl: process.env.NETLIFY_AI_GATEWAY_URL?.replace(/\/$/, '') } })` exactly like the gateway skill. Aspect via `config.imageConfig.aspectRatio` + `responseModalities: ['TEXT','IMAGE']`.
- OpenAI image models (`gpt-image-*`): `openai.images.generate({model, prompt, size})` mapping aspect 1:1→1024x1024, 3:2/16:9→1536x1024, 2:3/9:16→1024x1536; result `b64_json`.
- Typesafe classifier models are listed but not used in chat (reject with bad_request).

## Model catalog
`netlify/server/catalog.json` = `{ models: [...263], defaultModel }` captured from the original. Each: `{id, provider, name, vendor, kind:'chat'|'image'|'classifier', thinking: null | {style, levels, default, effort?}, temperature: bool, tags: []}`.
thinking.style ∈ `anthropic-adaptive`, `anthropic-budget` (has `effort:true`), `openai`, `gemini-level`, `gemini-budget`, `openrouter`. Levels ∈ auto, none, minimal, low, medium, high, xhigh, max.
- `GET /api/models` → the catalog, **plus add `vision: boolean`** to each chat model (anthropic all true; openai gpt-4o*, gpt-4.1*, gpt-5*, gpt-6*, o3, chat-latest true; gemini chat true; openrouter true when id matches /vl|vision|gemma-3|gemma-4|llama-4|grok-4|kimi-k3|qwen3\.[5-8]|mimo|glimpse|perceptron|nemotron-3\.5-super-vl/; else false). Response header `Netlify-CDN-Cache-Control: public, max-age=300, durable` and `Cache-Control: public, max-age=300`.
- Thinking mapping:
  - anthropic-adaptive: level none → omit thinking. Otherwise `thinking: {type:'adaptive', display:'summarized'}` (check the claude-api skill for the exact current field names for adaptive thinking + effort, e.g. `output_config: {effort}`) with effort = level (low/medium/high/xhigh/max). Default max_tokens 32000 (cap 128000 → but keep ≤ 64000 unless user set maxTokens).
  - anthropic-budget (Opus 4.5): none → no thinking; low/medium/high → `thinking:{type:'enabled', budget_tokens: 2048/8192/24000}` and effort param if the skill says supported. Ensure max_tokens > budget.
  - openai: `reasoning:{effort: level}` (`none`/`minimal` pass as-is).
  - openrouter: auto → omit; none → `reasoning:{enabled:false}` (or `{effort:'none'}`); low/medium/high → `reasoning:{effort}`. Reasoning text arrives as `delta.reasoning` or `delta.reasoning_content` → emit thinking. If the provider rejects tools (error mentioning tools / tool use not supported / 404 "No endpoints found that support tool use"), retry without tools and emit notice `no_tools`. Same retry for reasoning param rejection (retry without reasoning).
- Temperature only when `model.temperature === true` and the client passed it.

## POST /api/chat  → NDJSON stream (`content-type: application/x-ndjson`, one JSON per line)
Request body:
```json
{ "model": "id", "system": "optional", "thinking": "level|undefined", "maxTokens": 4096, "temperature": 0.7,
  "messages": [ { "role": "user|assistant", "content": "text", "images": [ { "mediaType": "image/png", "data": "<base64 no prefix>" } ] } ],
  "tools": { "builtin": ["web_search","fetch_webpage","calculate","get_current_time"],
             "mcp": [ { "name": "DeepWiki", "url": "https://...", "headers": { "Authorization": "..." } } ],
             "custom": [ { "id": "abc", "token": "optional" } ] } }
```
`images` is optional and only on user turns; convert into each provider's image content format (Anthropic image block base64, OpenAI Responses `input_image` with data URL, chat.completions `image_url` data URL, Gemini `inlineData`). Limit: 6 images/message, total body ≤ ~12MB (reject 413 beyond).
Always append to the system prompt a short context line: current date (Gregorian + Persian via `Intl.DateTimeFormat('fa-IR-u-ca-persian')`) and "Reply in the user's language; Persian answers use proper Persian typography." Keep it short.

Events (exact field names — the client depends on them):
- `{type:'text', text}` — answer delta
- `{type:'thinking', text}` — reasoning/thought summary delta
- `{type:'step'}` — emitted when a new model turn starts after tool results
- `{type:'tool_call', id, name, label, source:'builtin'|'mcp'|'custom', args}` — label = Persian label for builtin, `"<server name> · <tool>"` for MCP/custom
- `{type:'tool_result', id, ok:boolean, output:string, ms}` — output truncated to ~12k chars for the event (send up to ~40k to the model)
- `{type:'sources', items:[{title, url}]}` — NEW: emitted after web_search with citation links (dedupe by url, max 8)
- `{type:'usage', input, output, reasoning}` — summed over all steps, emit once at the end
- `{type:'notice', code, detail?}` — codes: `max_tokens`, `refusal`, `blocked`, `no_summary`, `max_steps`, `no_tools`, `mcp_failed` (detail = server name + short error)
- `{type:'error', code, status?, message}` — codes: `rate_limit` (429), `not_found` (404 / model not found), `bad_request` (400/422), `auth` (401/403), `upstream` (5xx/overloaded/timeout), `provider` (other), `request` (our validation)
- `{type:'done', ms}` — always last (also after error)
Tool loop: up to 10 model steps; after the 10th step with pending tool calls, stop and emit `max_steps`. Execute tool calls of one step in parallel. Abort upstream work when the client disconnects (`c.req.raw.signal`). Send a keepalive (e.g. emit nothing—but make sure headers are sent immediately: return the stream Response right away, do all work inside the stream) — the platform needs headers within 20 s.
Tool names sent to the model must be unique and match `^[a-zA-Z0-9_-]{1,64}$`: builtin as is; MCP/custom tools prefixed e.g. `deepwiki__ask_wiki_question` (sanitize + dedupe). Map back on call.
Validate: model must exist and be kind chat (else error request). Messages non-empty, ≤ 200 messages.

## Built-in tools — `GET /api/tools` → `{tools:[{name,label,description}]}`
Use exactly these (descriptions in English, labels in Persian):
- `web_search` «جستجوی وب»: "Search the live web and get a concise, cited answer. Use for recent events, facts you are unsure about, prices, documentation or anything after your training cutoff." params `{query: string}`. Implement with Gemini Google Search grounding (`gemini-3-flash-preview`, `config.tools:[{googleSearch:{}}]`), return answer text + numbered source list from `groundingMetadata.groundingChunks[].web {uri,title}`. Fallback on failure: OpenRouter `perplexity/sonar` via OpenAI SDK chat.completions (citations in `citations`/`annotations`). Emit `sources` event.
- `fetch_webpage` «خواندن صفحهٔ وب»: "Download a public web page or text file by URL and return its readable text content." `{url}`. SSRF-safe fetch (see below), strip scripts/styles/tags → readable text, cap 40k chars, 15 s timeout, max 3 MB, follow ≤5 redirects re-checking each.
- `calculate` «ماشین‌حساب»: "Evaluate a math expression exactly. Supports + - * / % ^ !, parentheses, pi, e and functions sqrt, cbrt, abs, round, floor, ceil, sin, cos, tan, asin, acos, atan, log (base 10), log2, ln, exp, min, max, pow." `{expression}` — write a safe recursive-descent parser (no eval). Use BigInt-exact integer arithmetic for + - * ^ ! when operands are integers (so 2^64 is exact), floats otherwise. Accept Persian/Arabic digits and × ÷ − signs.
- `get_current_time` «تاریخ و ساعت»: "Get the current date and time, in both the Gregorian and the Persian (Solar Hijri) calendar." `{timezone?}` default Asia/Tehran; include weekday names, ISO, and days until next Nowruz (1 Farvardin, Mar 20/21 — compute via Intl persian calendar).

## SSRF guard (house rule — mandatory)
Any server-side fetch of a user-supplied URL (fetch_webpage, custom HTTP tools, MCP client connections, inspect): only http/https, resolve hostname with `dns.lookup(all:true)` and refuse loopback, private (10/8, 172.16/12, 192.168/16), link-local 169.254/16 (incl. 169.254.169.254), CGNAT 100.64/10, 0.0.0.0/8, multicast, IPv6 ::1, fc00::/7, fe80::/10, IPv4-mapped variants; re-check after every redirect (use `redirect:'manual'`). No generic proxy endpoint. Exception: MCP URLs that point to this site's own origin (`/mcp` or `/mcp/:id` on the same host as the request) should be handled **in-process** (call the local handler directly) rather than via network.

## MCP
Implement MCP JSON-RPC yourself (no SDK needed), protocol version `2025-06-18` (accept client-sent versions `2025-03-26`, `2024-11-05` too).
### Client (used by chat + inspect)
Streamable HTTP: POST JSON-RPC with headers `content-type: application/json`, `accept: application/json, text/event-stream`, user headers, `mcp-protocol-version` after init, `mcp-session-id` if returned. Response may be JSON or SSE (parse `data:` lines; take the message whose `id` matches). Flow: initialize → notifications/initialized (ignore 202) → tools/list (follow nextCursor up to 5 pages) → tools/call. Timeouts: 15 s connect/list, 60 s call. Tool result → text: join `content[]` text items; images → "[image]"; `structuredContent` → JSON; `isError` → ok:false. Cache tool lists per (url+headers hash) for 60 s in memory. If a server fails during chat setup, skip it and emit notice `mcp_failed` with detail.
- `POST /api/mcp/inspect` `{url, headers}` → `{ok:true, ms, protocolVersion, serverInfo, instructions, tools:[{name,title,description,inputSchema}]}` or `{ok:false, error}` (HTTP 200 either way, error string in English is OK).
### Internal server `/mcp` (Streamable HTTP, stateless)
serverInfo `{name:'modelkhaneh', version:'4.0.0'}`, instructions "Utility tools from Modelkhaneh: exact calculator, Gregorian + Persian date/time, and a safe web page reader.", tools: calculate, get_current_time, fetch_webpage with JSON Schema inputSchema. Methods: initialize, notifications/* (→202 empty), ping, tools/list, tools/call (errors as `isError:true` result), unknown → JSON-RPC error -32601. Support batch arrays. GET → 405. DELETE → 200. OPTIONS + CORS headers on all MCP responses: allow-origin *, allow-headers `content-type, authorization, accept, mcp-session-id, mcp-protocol-version, last-event-id`, allow-methods `GET, POST, DELETE, OPTIONS`, expose `mcp-session-id`. Respond `application/json`. `cache-control: no-store`.
### Custom servers `/mcp/:id`
Same protocol; tools come from the stored definition; serverInfo name = server name; instructions = stored instructions. If protected, require `Authorization: Bearer <token>` (compare sha256 hash, timing-safe) → 401 JSON-RPC error otherwise.
Tool kinds (definition `{name, description, kind, params:[{name,type:'string'|'number'|'integer'|'boolean',description,required}], template?, model?, http?:{method,url,headers:{},body}}`):
- `template`: replace `{{param}}` (and `{{args}}` = JSON of all args) in template, return text.
- `http`: substitute `{{param}}` into url (URL-encoded), headers (raw) and body (raw; if body empty and method not GET/DELETE, send JSON of args with content-type json). SSRF-safe fetch, 20 s timeout, cap response 40k chars; pretty-print JSON responses; non-2xx → ok:false with status + body snippet.
- `prompt`: run `model` (any anthropic/openai/gemini chat model from catalog; default `gpt-5.4-mini`) with the substituted template as user message, non-streaming, max ~2000 tokens, minimal/low reasoning; return the text.
inputSchema built from params.

### Custom server CRUD (Netlify Database + Drizzle; schema in `db/schema.ts` per the netlify-database skill)
Table `custom_mcp_servers`: id (text pk, 10-char random url-safe), name, description, instructions, tools (jsonb), edit_key_hash, token_hash (nullable), created_at, updated_at.
- `POST /api/custom-mcp` body `{name, description, instructions, tools[], accessToken?}` → 201 `{server, editKey}`; editKey = random 32-byte hex returned only once; store hash.
- `GET /api/custom-mcp/:id` header `x-edit-key` → `{server}` (403 if key wrong, 404 if missing).
- `PUT /api/custom-mcp/:id` (x-edit-key) body same as POST; `accessToken` absent → keep token; `""` → remove protection; non-empty → set. → `{server}`.
- `DELETE /api/custom-mcp/:id` (x-edit-key) → `{ok:true}`.
- `POST /api/custom-mcp/test` `{tool, args}` → `{ok, output}` or `{ok:false, error}` (runs the tool definition without saving).
`server` object returned to client: `{id, name, description, instructions, protected:boolean, tools:[...definitions]}`.
Validation: name 1–60 chars; ≤ 30 tools; tool name `^[a-zA-Z][a-zA-Z0-9_-]{0,47}$`, unique; description ≤ 1000; template ≤ 8000; ≤ 15 params each with valid names; http url must be http(s). Errors → 400 `{error:'<Persian message>'}`.
In chat, `tools.custom:[{id, token}]` loads the definition from DB and runs tools in-process (token must match if protected, else mcp_failed notice).

## Shares (Netlify Database)
Table `shares`: id (text pk, 12 chars), title, payload (jsonb), created_at.
- `POST /api/share` body `{title, system?, messages:[{role, content, model?, modelName?, thinking?, images?:[url strings], sources?, tools?:[{label, ok}]}]}` → 201 `{id}`. Limits: ≤ 300 messages, body ≤ 1.5 MB, strip anything else; image urls only allowed if they start with `/api/files/` or `https://`.
- `GET /api/share/:id` → `{share:{id, title, system, messages, createdAt}}` (404 `{error}`). Cache header `Netlify-CDN-Cache-Control: public, max-age=86400, durable`.

## Image generation — `POST /api/image`
Body `{model, prompt, aspect:'1:1'|'3:2'|'2:3'|'16:9'|'9:16', images?:[{mediaType,data}]}` (images = optional reference images for editing; Gemini supports them as inlineData parts; for gpt-image ignore them or use images.edit if simple). NDJSON stream with same events: optional `text`, `{type:'images', urls:[...]}`, `error`, `done`.
Store each generated image in **Netlify Blobs** store `generated` under a random key (with `metadata: {contentType}`) and return url `/api/files/<key>`.
`GET /api/files/:key` → streams the blob with its content type and `Cache-Control: public, max-age=31536000, immutable`; 404 if missing. Validate key `^[a-zA-Z0-9_-]{8,64}\.(png|jpg|jpeg|webp)$`.

## Small AI helpers (use a cheap, fast model: `gemini-3.1-flash-lite` with thinkingLevel minimal or low; fallback `gpt-5.4-nano` with reasoning effort none/minimal)
- `POST /api/title` `{text, reply?}` → `{title}`: a 2–6 word title in the user's language, no quotes/punctuation at the ends, ≤ 60 chars.
- `POST /api/suggest` `{messages:[last ≤ 4 {role, content}] }` → `{suggestions:[3 short follow-up questions the USER might ask next, in the conversation language, each ≤ 90 chars]}` — ask for JSON, parse robustly; on failure return `{suggestions:[]}`.
- `POST /api/enhance` `{text}` → `{text}`: rewrite the user's prompt to be clearer and more effective, same language, return only the rewritten prompt.
Cap inputs (8k chars). These must never throw 500 for model errors: return 200 with empty/fallback values plus `error` field.

## General
- Use `c.req.raw.signal` to abort upstream when client disconnects.
- JSON body parse errors → 400 `{error}`.
- Module-scope SDK clients. Lazy-import heavy modules is fine.
- Map provider errors (status / error.type: rate_limit_error, overloaded_error, not_found_error, invalid_request_error, authentication_error…) to the error codes above; message = provider message (short).
- Anthropic stream: handle `thinking_delta`, `text_delta`, `input_json_delta` for tool_use; `stop_reason` max_tokens→notice max_tokens, refusal→notice refusal. Pass tool results back as `tool_result` blocks; keep thinking blocks (with signatures) in the assistant turn when continuing a tool loop (required by API).
- OpenAI Responses: events `response.output_text.delta`, `response.reasoning_summary_text.delta`, function_call items (`response.output_item.done` with type function_call → name, arguments, call_id); continue loop by passing previous `output` items + `function_call_output` items (store:false → include reasoning items with encrypted content: request `include:['reasoning.encrypted_content']` and `store:false`). `incomplete_details.reason === 'max_output_tokens'` → max_tokens notice; content_filter → blocked.
- Gemini: function declarations via `config.tools:[{functionDeclarations}]`, function calls in `part.functionCall`, respond with `functionResponse` parts; keep the model's content (including thoughtSignature) in history. finishReason MAX_TOKENS→max_tokens, SAFETY/PROHIBITED_CONTENT→blocked.
- chat.completions (openrouter/meta): stream with `stream_options:{include_usage:true}`, accumulate tool_call deltas by index; finish_reason length→max_tokens, content_filter→blocked.
- JSON Schema for tools: MCP inputSchema passed through (strip `$schema`; ensure `type:'object'` & `properties`); Gemini needs a cleaned schema (remove unsupported keys like `$schema`, `additionalProperties`, `default` if they cause errors — use `parametersJsonSchema` if the SDK supports it, else clean).

Deliverables: `netlify/server/index.mjs` (+ lib modules), `db/schema.ts` + migrations per the skill, updated `package.json` deps (keep `"type":"module"`, engines node >=24), `netlify.toml` (keep publish + redirect, add whatever the DB skill requires). When done, reply with a concise summary: files created, any deviations from this spec, and anything the frontend must know.
