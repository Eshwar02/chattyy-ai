import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud history is not configured." }, { status: 503 });
  const { id } = await params;
  let body: { title?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 160) return NextResponse.json({ error: "Title must be 1–160 characters." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("conversations").update({ title: body.title.trim() }).eq("id", id);
  if (error) return NextResponse.json({ error: "Could not rename conversation." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud history is not configured." }, { status: 503 });
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("conversations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Could not delete conversation." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
