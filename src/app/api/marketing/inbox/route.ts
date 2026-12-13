import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { handleInboxAction, listInboxThreads } from "@/lib/marketing/store";
import { inboxActionSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const data = await listInboxThreads(auth.session);
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load inbox", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
    "creative_staff",
  ]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = inboxActionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid inbox action", 400);
  }
  try {
    const result = await handleInboxAction(auth.session, parsed.data);
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Inbox action failed", 400);
  }
}
