import { NextRequest } from "next/server";

export const runtime = "nodejs";

type ChatMessage = { role: "user" | "assistant"; content: string };

const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8_000;
const rateWindows = new Map<string, { count: number; startedAt: number }>();

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Record<string, unknown>;
  return (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" && message.content.trim().length > 0 &&
    message.content.length <= MAX_MESSAGE_LENGTH;
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if (rateWindows.size > 10_000) {
    for (const [key, value] of rateWindows) if (now - value.startedAt > 60_000) rateWindows.delete(key);
  }
  const window = rateWindows.get(ip);
  if (!window || now - window.startedAt > 60_000) rateWindows.set(ip, { count: 1, startedAt: now });
  else if (window.count >= 20) return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  else window.count += 1;
  if (Number(request.headers.get("content-length") || 0) > 128_000) return Response.json({ error: "Request is too large." }, { status: 413 });

  let body: { messages?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0 ||
      body.messages.length > MAX_MESSAGES || !body.messages.every(isMessage) ||
      (body.messages[body.messages.length - 1] as ChatMessage | undefined)?.role !== "user") {
    return Response.json({ error: "Send 1–40 valid messages, ending with a user message." }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return Response.json({ error: "AI provider is not configured. Add OPENAI_API_KEY on the server." }, { status: 503 });

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: body.messages, stream: true }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", abort);
    const message = error instanceof Error && error.name === "AbortError"
      ? "AI request timed out. Try again."
      : "Could not reach the AI provider. Check server configuration and try again.";
    return Response.json({ error: message }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", abort);
    // Do not forward provider response bodies: they can contain sensitive account details.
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
        output.close();
      } catch {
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
