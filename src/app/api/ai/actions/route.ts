import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { confirmAndExecuteAiAction } from "@/lib/ai/actions";
import { listAiActionAudits } from "@/lib/ai/memory-store";

const actionSchema = z.object({
  action_type: z.enum([
    "create_task",
    "create_campaign_draft",
    "create_content_idea",
    "prepare_announcement",
    "navigate_to_page",
  ]),
  payload: z.record(z.unknown()),
  decision: z.enum(["confirm", "reject"]),
});

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const audits = await listAiActionAudits(auth.session);
    return NextResponse.json({ audits });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load action logs", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid AI action request", 400);
  }
  try {
    const res = await confirmAndExecuteAiAction(auth.session, parsed.data);
    return NextResponse.json(res);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "AI action failed", 403);
  }
}
