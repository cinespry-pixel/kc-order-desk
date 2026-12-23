import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { acquireOrderLock, releaseOrderLock } from "@/lib/ops-store";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Managing Director is strictly read-only — cannot acquire processing locks
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    platform?: "kc_workspace" | "shopify_admin";
  };

  const result = acquireOrderLock({
    order_id: id,
    staff_id: auth.session.user.id,
    staff_name: auth.session.user.full_name,
    platform: body.platform === "shopify_admin" ? "shopify_admin" : "kc_workspace",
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
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const isAdmin =
    auth.session.user.role_id === "team_lead" ||
    auth.session.user.role_id === "managing_director";
  const released = releaseOrderLock(id, auth.session.user.id, isAdmin);
  if (!released) {
    return jsonError("You cannot release another staff member's active lock.", 403);
  }
  return NextResponse.json({ ok: true });
}
