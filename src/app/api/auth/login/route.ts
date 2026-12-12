import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  isDevFixtureMode,
  recordAttendanceClockIn,
} from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid credentials format" },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;

  if (isDevFixtureMode()) {
    const { readDevState, writeDevState } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const profile = state.profiles.find(
      (p) => p.email.toLowerCase() === email.toLowerCase()
    );
    const expected = profile ? state.passwords[profile.email] : undefined;

    if (!profile || expected !== password) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    if (!profile.is_active) {
      return NextResponse.json(
        { error: "Account is deactivated. Contact your Team Lead." },
        { status: 403 }
      );
    }

    profile.last_seen_at = new Date().toISOString();
    writeDevState(state);
    await recordAttendanceClockIn(profile.id, true, "Auto clock-in on login");

    const res = NextResponse.json({ user: profile });
    res.cookies.set(DEV_SESSION_COOKIE, profile.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Authentication service is not configured" },
      { status: 500 }
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return NextResponse.json(
      { error: error?.message || "Invalid email or password" },
      { status: 401 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: "Account is deactivated. Contact your Team Lead." },
      { status: 403 }
    );
  }

  await recordAttendanceClockIn(data.user.id, false, "Auto clock-in on login");
  return NextResponse.json({ user: profile });
}
