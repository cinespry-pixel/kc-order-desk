import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { generateWorkspaceInsights, updateInsightStatus } from "@/lib/ai/insights";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const insights = await generateWorkspaceInsights(auth.session);
    return NextResponse.json({ insights });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to compute insights", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["dismissed", "snoozed", "active"]),
});

export async function PATCH(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid insight update", 400);
  try {
    await updateInsightStatus(auth.session, parsed.data.id, parsed.data.status);
    const insights = await generateWorkspaceInsights(auth.session);
    return NextResponse.json({ insights });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Update failed", 400);
  }
}
