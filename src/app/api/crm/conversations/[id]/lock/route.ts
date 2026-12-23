import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { acquireCrmLock, releaseCrmLock } from "@/lib/crm-store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const result = acquireCrmLock({
    conversation_id: id,
    staff_id: auth.session.user.id,
    staff_name: auth.session.user.full_name,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.message, lock: result.lock },
      { status: 423 }
    );
  }
  return NextResponse.json({ ok: true, lock: result.lock });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const ok = releaseCrmLock(id, auth.session.user.id, auth.session.user.role_id === "team_lead");
  if (!ok) return jsonError("Cannot release another staff member's reply lock.", 403);
  return NextResponse.json({ ok: true });
}
