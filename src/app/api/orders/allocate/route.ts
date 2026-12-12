import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runAutoAllocation } from "@/lib/data-repository";

export async function POST() {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  try {
    const result = await runAutoAllocation(auth.session.user.id, auth.session.isDevFixture);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Allocation failed", 500);
  }
}
