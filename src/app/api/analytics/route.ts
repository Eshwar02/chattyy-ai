import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) return new NextResponse(null, { status: 204 });
  let body: { success?: unknown; durationMs?: unknown; model?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.success !== "boolean" || typeof body.durationMs !== "number" || !Number.isInteger(body.durationMs) || body.durationMs < 0 || body.durationMs > 300_000 || typeof body.model !== "string" || body.model.length > 80) return NextResponse.json({ error: "Invalid usage event." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: true });
  const { error } = await supabase.from("usage_events").insert({ user_id: user.id, model: body.model, success: body.success, duration_ms: body.durationMs });
  return error ? NextResponse.json({ error: "Could not record usage." }, { status: 500 }) : NextResponse.json({ ok: true });
}

export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Analytics are not configured." }, { status: 503 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (user.app_metadata?.role !== "admin") return NextResponse.json({ error: "Admin role required." }, { status: 403 });
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("usage_events").select("success,duration_ms,created_at,model").gte("created_at", since).order("created_at", { ascending: false }).limit(5000);
  if (error) return NextResponse.json({ error: "Could not load usage metrics." }, { status: 500 });
  const rows = data ?? [];
  const total = rows.length;
  const successful = rows.filter((row) => row.success);
  const avgMs = total ? Math.round(rows.reduce((sum, row) => sum + row.duration_ms, 0) / total) : 0;
  return NextResponse.json({ days: 30, total, successRate: total ? Math.round(successful.length / total * 100) : 0, averageDurationMs: avgMs, models: [...new Set(rows.map((row) => row.model))], daily: Object.entries(rows.reduce<Record<string, number>>((counts, row) => { const day = row.created_at.slice(0, 10); counts[day] = (counts[day] ?? 0) + 1; return counts; }, {})).sort(([a], [b]) => a.localeCompare(b)) });
}
