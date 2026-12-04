import { NextRequest } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";

type ChatMessage = { role: "user" | "assistant"; content: string };

const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8_000;
const rateWindows = new Map<string, { count: number; startedAt: number }>();

async function enforceRateLimit(ip: string, now: number): Promise<"allowed" | "limited" | "unavailable"> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const key = `orbit:chat:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
    try {
      const response = await fetch(`${redisUrl.replace(/\/$/, "")}/pipeline`, {
        method: "POST", headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, 60]]), cache: "no-store",
      });
      if (!response.ok) return "unavailable";
      const result = await response.json() as { result?: number }[];
      return (result[0]?.result ?? 0) > 20 ? "limited" : "allowed";
    } catch { return "unavailable"; }
  }
  const window = rateWindows.get(ip);
  if (!window || now - window.startedAt > 60_000) rateWindows.set(ip, { count: 1, startedAt: now });
  else if (window.count >= 20) return "limited";
  else window.count += 1;
  return "allowed";
}

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Record<string, unknown>;
  return (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" && message.content.trim().length > 0 &&
    message.content.length <= MAX_MESSAGE_LENGTH;
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if (rateWindows.size > 10_000) for (const [key, value] of rateWindows) if (now - value.startedAt > 60_000) rateWindows.delete(key);
  const limit = await enforceRateLimit(ip, now);
  if (limit === "limited") return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  if (limit === "unavailable") return Response.json({ error: "Abuse protection is temporarily unavailable." }, { status: 503 });

  let body: { messages?: unknown; style?: unknown; language?: unknown; customInstructions?: unknown };
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 128_000) return Response.json({ error: "Request is too large." }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0 ||
      body.messages.length > MAX_MESSAGES || !body.messages.every(isMessage) ||
      (body.messages[body.messages.length - 1] as ChatMessage | undefined)?.role !== "user") {
    return Response.json({ error: "Send 1–40 valid messages, ending with a user message." }, { status: 400 });
  }

  const style = body.style === "concise" || body.style === "detailed" ? body.style : "balanced";
  const language = typeof body.language === "string" && /^[\p{L}\p{M} -]{2,40}$/u.test(body.language) ? body.language : "English";
  const customInstructions = typeof body.customInstructions === "string" ? body.customInstructions.slice(0, 1200).trim() : "";

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return Response.json({ error: "Groq is not configured. Add GROQ_API_KEY on the server." }, { status: 503 });

  const baseUrl = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: `Reply in ${language}. Use a ${style} response style.${customInstructions ? ` Follow these user preferences where appropriate: ${customInstructions}` : ""}` }, ...body.messages], stream: true }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", abort);
    const message = error instanceof Error && error.name === "AbortError"
      ? "AI request timed out. Try again."
      : "Could not reach the AI provider. Check server configuration and try again.";
    console.warn(JSON.stringify({ event: "chat_provider_error", reason: error instanceof Error && error.name === "AbortError" ? "timeout" : "connection", durationMs: Date.now() - startedAt, model }));
    return Response.json({ error: message }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", abort);
    // Do not forward provider response bodies: they can contain sensitive account details.
    console.warn(JSON.stringify({ event: "chat_provider_error", reason: "upstream_status", status: upstream.status, durationMs: Date.now() - startedAt, model }));
    return Response.json({ error: upstream.status === 429
      ? "AI provider is busy. Wait a moment and try again."
      : "AI provider rejected the request. Check the server key and model." }, { status: upstream.status === 429 ? 429 : 502 });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(output) {
      let buffer = "";
      const reader = upstream.body!.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (data === "[DONE]") { output.close(); return; }
            try {
              const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: unknown } }> };
              const content = parsed.choices?.[0]?.delta?.content;
              if (typeof content === "string") output.enqueue(encoder.encode(content));
            } catch { /* Ignore incomplete or non-content provider events. */ }
          }
        }
        console.info(JSON.stringify({ event: "chat_provider_complete", durationMs: Date.now() - startedAt, model }));
        output.close();
      } catch {
        console.warn(JSON.stringify({ event: "chat_provider_error", reason: "stream_interrupted", durationMs: Date.now() - startedAt, model }));
        output.error(new Error("AI response stream interrupted."));
      } finally {
        reader.releaseLock();
        clearTimeout(timeout);
        request.signal.removeEventListener("abort", abort);
      }
    },
    cancel() { controller.abort(); clearTimeout(timeout); request.signal.removeEventListener("abort", abort); },
  });

  return new Response(stream, { headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Content-Type-Options": "nosniff",
  } });
}
