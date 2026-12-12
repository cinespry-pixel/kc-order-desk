import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runBulkOrderAction } from "@/lib/data-repository";
import { bulkOrderActionSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = bulkOrderActionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid bulk action", 400);
  }

  try {
    const result = await runBulkOrderAction(auth.session, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Bulk operation failed", 400);
  }
}
