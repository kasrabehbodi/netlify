# مدل‌خانه (Modelkhaneh)

A Persian (RTL) multi-model AI chat application powered by Netlify AI Gateway, supporting 240+ chat and image generation models across Anthropic, OpenAI, Google Gemini, OpenRouter, and Meta, with built-in tools, custom MCP servers, and shareable conversations.

## Key Technologies
- **Frontend**: Static vanilla ES modules in `public/` (no build step), RTL Persian UI, marked + DOMPurify from CDN.
- **Backend**: Netlify Server (`netlify/server/index.mjs`) using Hono on Node.js 24+.
- **AI Inference**: Netlify AI Gateway with zero-config official SDKs (`@anthropic-ai/sdk`, `openai`, `@google/genai`).
- **Database**: Netlify Database (managed Postgres) with Drizzle ORM (`db/schema.ts`, `db/index.ts`, migrations in `netlify/database/migrations/`).
- **Object Storage**: Netlify Blobs (`generated` store) for AI-generated images served via `/api/files/:key`.

## Run Locally
```bash
npm install
npx netlify dev --port 8889
```

Note: Netlify AI Gateway activates automatically after the site's first production deploy on Netlify.
