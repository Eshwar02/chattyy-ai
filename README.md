# Orbit Chat

Orbit is a Next.js AI chat app based on `AI Chat Bot.pdf`. It streams AI replies through a server route, saves chats in browser storage, and supports Supabase accounts and cloud history when configured.

## Run locally

1. Install Node.js (20 or newer) and npm.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GROQ_API_KEY`. The app defaults to Groq's `openai/gpt-oss-20b` model using Groq's OpenAI-compatible endpoint.
4. Run `npm run dev` and open `http://localhost:3000`.

### Accounts and cloud history

Create a Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run [`supabase/migrations/0001_chat_schema.sql`](./supabase/migrations/0001_chat_schema.sql) in its SQL editor. Email/password sign-in is available at `/login`. Keep Row Level Security enabled; app accesses database through the signed-in user's session and never needs the service-role key.

Without a Groq key, the chat endpoint returns a setup error instead of a demo answer. Provider credentials stay on the server. The endpoint accepts at most 40 messages, caps each message at 8,000 characters, and applies a 60-second upstream timeout.

Never expose provider secrets in client code. Without Supabase settings, local browser history remains available; it is not cross-device storage. Configuring Supabase protects API routes behind sign-in and enables account-owned cloud history.

## Architecture direction

- Next.js App Router, React and TypeScript for the web app and initial server API.
- Tailwind CSS is configured; chat styling uses a minimal custom CSS layer and open-source Inter font.
- Supabase Auth and Postgres provide optional managed authentication and persistence.
- AI requests stream through a server route using an OpenAI-compatible provider.
- Browser storage supports local use; Supabase adds account-scoped sync across devices.

See [`PLAN.md`](./PLAN.md) for the PDF analysis, resolved technology choices, milestones and acceptance bar.

## Deploy

### Vercel

Import `Eshwar02/chattyy-ai` from GitHub in Vercel. Keep the detected Next.js framework and default build settings. Add the same environment variables as `.env.example` in Project Settings, then deploy. Vercel detects Next.js during import and supports its server routes.

### Render

Create a Blueprint from `Eshwar02/chattyy-ai` and select `render.yaml`. Enter the prompted secrets in Render. This is a Node web service because the app uses server routes; do not deploy it as a static site.

Set `GROQ_API_KEY` on each platform to enable AI responses. Set both Supabase variables and apply the SQL migration to enable sign-in and cloud history. Never commit `.env.local` or paste secrets into Git.
