import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud history is not configured." }, { status: 503 });
  const { id } = await params;
  let body: { feedback?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (body.feedback !== 1 && body.feedback !== -1 && body.feedback !== null) return NextResponse.json({ error: "Feedback must be 1, -1 or null." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("messages").update({ feedback: body.feedback }).eq("id", id).eq("role", "assistant");
  if (error) return NextResponse.json({ error: "Could not save feedback." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
