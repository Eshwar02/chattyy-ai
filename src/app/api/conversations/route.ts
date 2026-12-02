import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

type IncomingMessage = { role: "user" | "assistant"; content: string };
function validMessages(value: unknown): value is IncomingMessage[] {
  return Array.isArray(value) && value.length <= 40 && value.every((item) =>
    item && typeof item === "object" && ((item as IncomingMessage).role === "user" || (item as IncomingMessage).role === "assistant") &&
    typeof (item as IncomingMessage).content === "string" && (item as IncomingMessage).content.length > 0 && (item as IncomingMessage).content.length <= 8000 &&
    (typeof (item as IncomingMessage & { id?: unknown }).id !== "string" || /^[0-9a-f-]{36}$/i.test((item as IncomingMessage & { id: string }).id)));
}

export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud history is not configured." }, { status: 503 });
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("conversations")
    .select("id,title,updated_at,messages(id,role,content,feedback,created_at)")
    .order("updated_at", { ascending: false }).order("created_at", { ascending: true, referencedTable: "messages" }).limit(50);
  if (error) return NextResponse.json({ error: "Could not load conversations." }, { status: 500 });
  return NextResponse.json({ conversations: data });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud history is not configured." }, { status: 503 });
  let body: { id?: unknown; title?: unknown; messages?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.title !== "string" || body.title.length > 160 || !validMessages(body.messages)) {
    return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to sync conversations." }, { status: 401 });
  const { error: conversationError } = await supabase.from("conversations").upsert({ id: body.id, user_id: user.id, title: body.title, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (conversationError) return NextResponse.json({ error: "Could not save conversation." }, { status: 500 });
  const { error: deleteError } = await supabase.from("messages").delete().eq("conversation_id", body.id);
  if (deleteError) return NextResponse.json({ error: "Could not update conversation." }, { status: 500 });
  const rows = body.messages.map((message) => ({ ...message, conversation_id: body.id, user_id: user.id }));
  if (rows.length) {
    const { error } = await supabase.from("messages").insert(rows);
    if (error) return NextResponse.json({ error: "Could not save messages." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
