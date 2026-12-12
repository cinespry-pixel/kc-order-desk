import { NextResponse } from "next/server";
import { DEV_SESSION_COOKIE, isDevFixtureMode } from "@/lib/data-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (!isDevFixtureMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(DEV_SESSION_COOKIE);
  return res;
}
