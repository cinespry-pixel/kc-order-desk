import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  listAttendanceSessions,
  recordAttendanceClockIn,
  recordAttendanceClockOut,
} from "@/lib/data-repository";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const businessDate = searchParams.get("date") || undefined;
  const data = await listAttendanceSessions(auth.session, businessDate);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    action?: "clock_in" | "clock_out";
    note?: string;
  };

  if (body.action === "clock_out") {
    const session = await recordAttendanceClockOut(
      auth.session.user.id,
      auth.session.isDevFixture,
      body.note
    );
    return NextResponse.json({ session });
  }

  if (body.action === "clock_in") {
    const session = await recordAttendanceClockIn(
      auth.session.user.id,
      auth.session.isDevFixture,
      body.note
    );
    return NextResponse.json({ session });
  }

  return jsonError("Invalid attendance action", 400);
}
