# AI Chatbot project plan

## What the brief asks for

The eight-page brief describes a conversational AI assistant with a responsive web chat, user accounts, AI generated replies, saved conversations, realtime updates, user preferences and response ratings. It suggests admin usage/performance analytics as optional, and multilingual, voice and external-service integrations as later extensions. Its two-week schedule moves from setup and schema, through AI and frontend work, to reliability, realtime, personalization, security, analytics, deployment and documentation.

## Decisions to make the brief implementable

- **Web app:** Next.js (React) with TypeScript and Tailwind CSS.
- **Backend:** Next.js server route handlers initially. This keeps the first release deployable as one app and avoids maintaining a separate Express, Flask and Spring service (the brief lists all three as alternatives).
- **Database:** Supabase/Postgres for accounts, conversations and messages. The brief lists MongoDB and Supabase as alternatives; one relational store is enough for this data and Supabase provides managed auth.
- **Authentication:** Supabase Auth, with server-side session validation and row-level security before private chat history is exposed.
- **AI:** server-side OpenAI-compatible provider adapter; secrets remain in environment variables. A provider/model is not hard-coded into the browser.
- **Realtime:** begin with request/response streaming over HTTP. Add Supabase Realtime only if synchronized multi-client updates are needed; Socket.io is an alternative, not a parallel requirement.
- **First milestone:** a polished, responsive chat shell with local conversation state. External services are deliberately not claimed as connected until credentials and schema are configured.

## To-do list

### Milestone 1 — usable chat foundation
- [x] Initialize the Next.js + TypeScript app structure.
- [x] Build responsive chat UI, starter prompts, composer, loading feedback and local conversation history.
- [x] Document architecture choices and the full delivery plan.
- [x] Add an environment example.
- [x] Install dependencies.
- [x] Confirm the app builds locally (`npm run build`).
- [x] Connect composer to a server route and a configured AI provider; handle timeouts and provider errors.

### Milestone 2 — accounts and durable history
- [x] Add Supabase schema for profiles, conversations and ordered messages.
- [x] Add Supabase Auth sign up and sign in.
- [x] Enforce ownership using row-level security; validate inputs and authorize history operations server-side.
- [x] Persist conversations and messages; list, reopen, rename and delete conversations.

### Milestone 3 — interaction and personalization
- [x] Stream AI responses and show clear provider errors.
- [x] Add stop/retry controls for an in-progress response.
- [x] Add realtime synchronization for signed-in clients.
- [x] Add message feedback/rating.
- [x] Add profile preferences (assistant name, theme, response style, language, voice and custom instructions).
- [x] Add keyboard behavior, mobile layout and visible empty/error states.

### Milestone 4 — production readiness
- [x] Add basic per-process request limits, payload limits, timeouts and safe error handling.
- [x] Add optional distributed abuse controls (Upstash Redis) and structured production logs.
- [x] Add usage/performance analytics and admin view gated by immutable Auth app metadata.
- [ ] Add automated unit, integration and end-to-end coverage.
- [ ] Configure production secrets, deploy the app, database policies and backups.
- [x] Write setup, API, operations and user documentation.

### Later ideas from the brief
- [x] Language selection for multilingual replies (prompt-based; quality depends on model).
- [x] Voice input/output through browser speech APIs.
- [ ] External integrations such as calendar scheduling (OAuth provider credentials and consent flow not configured).
- [x] User-level model customization through response style and custom instructions; domain retrieval/training still needs a dataset and evaluation plan.

## Acceptance bar for the first release

A signed-in user can start a conversation, receive a streamed AI response, reload and find prior conversations, and only access their own data. The UI works on mobile and desktop, reports failures clearly, and keeps provider credentials on the server. Realtime sockets, analytics and advanced integrations are excluded until the core flow is reliable.
