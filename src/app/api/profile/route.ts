import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

const defaults = { assistantName: "Orbit", theme: "light", style: "balanced", language: "English", voice: false, customInstructions: "" };
const valid = (value: unknown) => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.assistantName === "string" && item.assistantName.length <= 40 &&
    (item.theme === "light" || item.theme === "dark") &&
    (item.style === "balanced" || item.style === "concise" || item.style === "detailed") &&
    typeof item.language === "string" && /^[\p{L}\p{M} -]{2,40}$/u.test(item.language) && typeof item.voice === "boolean" &&
    typeof item.customInstructions === "string" && item.customInstructions.length <= 1200;
};

export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud profile is not configured." }, { status: 503 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to load profile." }, { status: 401 });
  const { data, error } = await supabase.from("profiles").select("preferences").eq("id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Could not load profile." }, { status: 500 });
  return NextResponse.json({ preferences: { ...defaults, ...(data?.preferences ?? {}) } });
}

export async function PATCH(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Cloud profile is not configured." }, { status: 503 });
  let body: { preferences?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!valid(body.preferences)) return NextResponse.json({ error: "Invalid preferences." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save profile." }, { status: 401 });
  const { error } = await supabase.from("profiles").upsert({ id: user.id, preferences: body.preferences });
  if (error) return NextResponse.json({ error: "Could not save profile." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
