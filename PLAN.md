# Plan

1. [x] Import project, move catalog to `public/data/catalog.json`.
2. [x] Add `public/api.js`, `fixtures.js`, `lib.js`, `sharecodec.js` (preview-mode layer).
3. [ ] Wire `public/app.js` and `mcp.js` to use `api()`, `loadCatalog()`, `readNdjson()` from `api.js` and helpers from `lib.js` (replace direct `fetch('/api/...')`, local `toast/copy/renderMarkdown`). Show a "preview mode" badge when `isPreview()`.
4. [ ] Fix UI bugs found on review (e.g. unused `.toasts` container vs `#toast`, share/palette/library/stats buttons in `index.html` without handlers in `app.js`, missing `share.html` for the `/s/*` redirect, slash prompts, arena mode).
5. [ ] Visual polish and new features (image attachments, follow-up suggestions, auto titles, prompt library, stats panel, share page).
6. [ ] Backend: `netlify/server/index.mjs` (Hono, path `/api/*`, `/mcp*`) per `docs/BACKEND_SPEC.md`; serve the catalog from `public/data/catalog.json`.
7. [ ] Netlify Database (shares, custom MCP servers), Blobs (generated images).
8. [ ] Connect Netlify AI Gateway (Anthropic, OpenAI, Gemini, OpenRouter) for chat, images and helpers; then delete `fixtures.js`.
