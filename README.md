# Orbit Chat

Orbit is a Next.js AI chat app based on `AI Chat Bot.pdf`. It streams AI replies through a server route, saves chats in browser storage, and supports Supabase accounts and cloud history when configured. Conversations can be shared using read-only snapshot links.

## Run locally

1. Install Node.js (20 or newer) and npm.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GROQ_API_KEY`. The app defaults to Groq's `openai/gpt-oss-20b` model using Groq's OpenAI-compatible endpoint.
4. Run `npm run dev` and open `http://localhost:3000`.

## Checks

- `npm run build` creates the production build and runs Next.js lint/type validation.
- `npm run lint` still needs an ESLint configuration; it currently launches Next.js's interactive setup.
- `npm run test:load` runs local-only GET load and stress checks against `/login`; start the app first. It refuses remote targets unless `ALLOW_REMOTE_LOAD=true`.

### QA results (2026-12-04)

- **Build:** `npm run build` passed.
- **Load:** 400 `/login` requests at concurrency 40; 400/400 HTTP 200, 731.3 requests/sec, p50 50.3 ms, p95 76.5 ms, max 191.8 ms.
- **Stress:** 1,000 `/login` requests at concurrency 200; 1,000/1,000 HTTP 200, 1,199.8 requests/sec, p50 136.7 ms, p95 298.7 ms, max 300 ms.
- **Usability smoke:** Chrome headless, 390 × 844 phone viewport; inspected chat home and login screens. Main controls and form fields fit without visible horizontal overflow or clipping. Keyboard and error-state behavior also reviewed in source.
- **Login:** `/login` rendered HTTP 200 with email/password inputs. Supabase rejected one invalid-credentials attempt with HTTP 400 `invalid_credentials`. Successful sign-in was not tested because no test account credentials were supplied.
- **Deployment availability:** Vercel `/` and `/login` returned HTTP 200.

Load/stress numbers are one local run against static `/login` GETs on the development machine, not a capacity benchmark. They do not exercise Groq, Supabase queries, multiple app instances or production load. No real AI requests were sent during load testing.

### Accounts and cloud history

Create a Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run every SQL migration in [`supabase/migrations`](./supabase/migrations) in filename order. Email/password sign-in and registration are available at `/login`; the form checks email syntax, while Supabase confirmation verifies mailbox ownership when enabled. Keep Row Level Security enabled; app accesses database through the signed-in user's session and never needs the service-role key.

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
4. For distributed rate limiting, also add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from an Upstash Redis database. Without these, rate limits are per-process and may reset across server instances.
5. Save, then redeploy the latest production deployment. Environment changes only apply to new deployments.

`GROQ_MODEL` defaults to `openai/gpt-oss-20b`; `GROQ_BASE_URL` defaults to `https://api.groq.com/openai/v1`. Change these only if selecting another Groq-compatible model or endpoint.

### Render

1. In Render, select **New → Blueprint**.
2. Connect GitHub and choose `Eshwar02/chattyy-ai`, branch `main`, Blueprint file `render.yaml`.
3. Enter `GROQ_API_KEY` when prompted. Add the two Supabase variables if enabling accounts and cloud history. Add Upstash REST URL and token for distributed rate limiting.
4. Review and select **Deploy Blueprint**. Render creates a Node web service; this app needs server routes, so do not configure it as a static site.
5. After deploy, copy the `onrender.com` URL from the service page.

### Supabase setup

1. In your Supabase project, open **SQL Editor → New query**.
2. Run every migration in [`supabase/migrations`](./supabase/migrations) in filename order. This creates the chat schema, preferences, Realtime publication entries and analytics policies.
3. Find the project URL and anon/publishable key in the Supabase API settings. Add them as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel and Render.
4. In **Authentication → URL Configuration**, set Site URL to `https://chattyy-ai.vercel.app`. Add these Redirect URLs:

   - `http://localhost:3000/auth/callback`
   - `https://chattyy-ai.vercel.app/auth/callback`
   - `https://<your-render-service>.onrender.com/auth/callback`

   Replace the last URL with the service URL shown by Render.

Never commit `.env.local` or paste secrets into Git. The app does not use a Supabase service-role key.

### Preferences, realtime and analytics

Preferences sync to the signed-in profile; guests keep preferences in browser storage. Realtime refreshes conversation history across signed-in clients. The migrations add conversations and messages to the `supabase_realtime` publication when that publication exists.

`/admin` shows request count, success rate and response duration for the last 30 days. To grant access, set `app_metadata.role` to `admin` for the user in Supabase Auth, then have them refresh their session. Never use editable user metadata for admin authorization. Analytics access is also checked by RLS.

Voice dictation and speech playback use browser speech APIs and require browser support and microphone permission. Language and response style are sent as assistant instructions; they do not translate prior messages.

### API and operations

See [`docs/operations.md`](./docs/operations.md) for endpoint contracts, migrations, logging, limits, backup guidance and production runbook.
