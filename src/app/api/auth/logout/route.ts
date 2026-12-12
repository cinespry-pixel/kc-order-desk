import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  getCurrentSession,
  isDevFixtureMode,
  recordAttendanceClockOut,
} from "@/lib/data-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const session = await getCurrentSession();
  if (session) {
    await recordAttendanceClockOut(session.user.id, session.isDevFixture, "Auto clock-out on logout");
  }
  if (!isDevFixtureMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(DEV_SESSION_COOKIE);
  return res;
}
