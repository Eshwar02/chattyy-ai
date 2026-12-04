# Operations guide

## API

| Route | Method | Access | Purpose |
| --- | --- | --- | --- |
| `/api/chat` | `POST` | Public; provider key stays server side | Streams assistant response. Accepts up to 40 messages, 8,000 chars each; optional `style`, `language`, and `customInstructions`. |
| `/api/conversations` | `GET`, `POST` | Signed-in Supabase user | List and save owned conversations. RLS enforces ownership. |
| `/api/conversations/:id` | `PATCH`, `DELETE` | Signed-in owner | Rename or delete conversation. |
| `/api/messages/:id` | `PATCH` | Signed-in owner | Save response rating. |
| `/api/profile` | `GET`, `PATCH` | Signed-in user | Load and save personal preferences. |
| `/api/analytics` | `POST` | Signed-in users are recorded; guests are ignored | Record response success and duration. |
| `/api/analytics` | `GET` | Admin `app_metadata.role=admin` | Read last 30 days of usage metrics. |

## Database and access

Apply SQL files from `supabase/migrations` in lexicographic order. Keep RLS enabled. Do not add a Supabase service-role key to this app. Admin role belongs in Auth `app_metadata`, which users cannot edit themselves. The usage table policy checks this claim in the JWT; users can insert only their own usage records.

After migrations, configure Auth Site URL and callback URLs for every deployed origin. Enable email confirmation for production accounts. Configure Supabase backups and retention in the project dashboard; the app does not manage database backups.

## Abuse limits and logs

Chat accepts at most 20 requests per IP per minute, 40 context messages, 8,000 characters per message and 128 KB per request. It also applies a 60-second upstream timeout. Set both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to enforce limits across instances. Without them, the in-memory limit resets on process restart and is not shared between instances. If configured Redis is unavailable, chat fails closed with HTTP 503.

Server logs contain structured JSON events for provider completion/errors, duration, model and upstream status. They omit prompts, provider response bodies and IP addresses. Configure the hosting provider's log retention and alerting. `/admin` exposes aggregate usage only to admin users.

## Deploy and verify

1. Configure `GROQ_API_KEY`; optionally configure Supabase and Upstash variables.
2. Apply all migrations and Auth redirect settings before enabling account features.
3. Deploy the Node service using `render.yaml` or the connected Vercel project.
4. Open `/`, create a chat, verify streaming and then reload. With Supabase enabled, sign in and verify history syncs across two clients.
5. Test stop/retry, feedback, preferences, share links and mobile layout.
6. Grant a trusted account admin metadata and verify `/admin`; verify an ordinary user receives HTTP 403 from `/api/analytics` GET.
7. Confirm provider failures and rate limits appear as safe user messages, and inspect structured server logs for diagnostics.

## Known provider/browser limits

Voice input and output depend on browser Web Speech support and user microphone permission. Calendar providers need OAuth credentials and a consent flow; none are configured in this project. Language and response-style settings guide the model prompt and do not guarantee translation quality. Custom instructions are user supplied and should not contain secrets.
