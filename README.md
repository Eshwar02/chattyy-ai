# Orbit Chat

Orbit is a dark, ChatGPT-inspired AI chat app. It streams AI replies through a server route, saves chats in browser storage, and supports Supabase accounts and cloud history when configured. The interface includes a collapsible tool sidebar, a greeting and composer home screen, and responsive conversation views.

## Run locally

1. Install Node.js (20 or newer) and npm.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GROQ_API_KEY`. The app defaults to Groq's `openai/gpt-oss-20b` model using Groq's OpenAI-compatible endpoint.
4. Run `npm run dev` and open `http://localhost:3000`.

## Checks

- `npm run build` creates the production build and runs Next.js lint/type validation.
- `npm run lint` currently launches Next.js's interactive ESLint setup because this repository has no ESLint configuration yet.
- No separate automated test suite is configured in `package.json`.

### Accounts and cloud history

Create a Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run [`supabase/migrations/0001_chat_schema.sql`](./supabase/migrations/0001_chat_schema.sql) in its SQL editor. Email/password sign-in and registration are available at `/login`; the form checks email syntax, while Supabase confirmation verifies mailbox ownership when enabled. Keep Row Level Security enabled; app accesses database through the signed-in user's session and never needs the service-role key.

### Sharing conversations

Open a conversation and select **Share** to copy a read-only link. The link contains a snapshot of the conversation in its URL fragment, so it works without database setup and recipients cannot edit the owner's chat. Anyone who receives the link can read the snapshot; avoid sharing sensitive conversations. Links can become very long for large chats.

Each assistant response has a copy control below it, which copies that response's text.

Without a Groq key, the chat endpoint returns a setup error instead of a demo answer. Provider credentials stay on the server. The endpoint accepts at most 40 messages, caps each message at 8,000 characters, and applies a 60-second upstream timeout.

Never expose provider secrets in client code. Without Supabase settings, local browser history remains available; it is not cross-device storage. Configuring Supabase protects API routes behind sign-in and enables account-owned cloud history.

## Architecture direction

- Next.js App Router, React and TypeScript for the web app and initial server API.
- Tailwind CSS is configured; chat styling uses a minimal custom CSS layer and open-source Inter font.
- Supabase Auth and Postgres provide optional managed authentication and persistence.
- AI requests stream through a server route using an OpenAI-compatible provider.
- Browser storage supports local use; Supabase adds account-scoped sync across devices.
- Read-only share pages render a snapshot encoded in the share URL; shares are not stored or revocable on the server.

See [`PLAN.md`](./PLAN.md) for the PDF analysis, resolved technology choices, milestones and acceptance bar.

## Deploy

### Vercel

The production project is [chattyy-ai.vercel.app](https://chattyy-ai.vercel.app), connected to the `main` branch of this repository.

1. Open the project's **Settings → Environment Variables**.
2. Add `GROQ_API_KEY` with your Groq key as its value. Select **Production**. Never put the key in source control or a `NEXT_PUBLIC_` variable.
3. To enable sign-in and cloud history, also add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Save, then redeploy the latest production deployment. Environment changes only apply to new deployments.

`GROQ_MODEL` defaults to `openai/gpt-oss-20b`; `GROQ_BASE_URL` defaults to `https://api.groq.com/openai/v1`. Change these only if selecting another Groq-compatible model or endpoint.

### Render

1. In Render, select **New → Blueprint**.
2. Connect GitHub and choose `Eshwar02/chattyy-ai`, branch `main`, Blueprint file `render.yaml`.
3. Enter `GROQ_API_KEY` when prompted. Add the two Supabase variables if enabling accounts and cloud history.
4. Review and select **Deploy Blueprint**. Render creates a Node web service; this app needs server routes, so do not configure it as a static site.
5. After deploy, copy the `onrender.com` URL from the service page.

### Supabase setup

1. In your Supabase project, open **SQL Editor → New query**.
2. Copy and run [`supabase/migrations/0001_chat_schema.sql`](./supabase/migrations/0001_chat_schema.sql). It creates the chat tables and row-level security policies.
3. Find the project URL and anon/publishable key in the Supabase API settings. Add them as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel and Render.
4. In **Authentication → URL Configuration**, set Site URL to `https://chattyy-ai.vercel.app`. Add these Redirect URLs:

   - `http://localhost:3000/auth/callback`
   - `https://chattyy-ai.vercel.app/auth/callback`
   - `https://<your-render-service>.onrender.com/auth/callback`

   Replace the last URL with the service URL shown by Render.

Never commit `.env.local` or paste secrets into Git. The app does not use a Supabase service-role key.
