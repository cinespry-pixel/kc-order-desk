import { NextResponse } from "next/server";
import { getCurrentSession, isDevFixtureMode, runOperationalCronTick } from "@/lib/data-repository";

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const headerSecret = request.headers.get("x-cron-secret");

  if (cronSecret && headerSecret === cronSecret) {
    const result = await runOperationalCronTick(isDevFixtureMode());
    return NextResponse.json(result);
  }

  // Also allow authenticated Team Lead to run manual tick from Automation Settings
  const session = await getCurrentSession();
  if (!session || session.user.role_id !== "team_lead") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runOperationalCronTick(session.isDevFixture);
  return NextResponse.json(result);
}
