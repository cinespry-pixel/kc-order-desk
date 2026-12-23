import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import {
  addOpsOrderNote,
  getActiveOrderLock,
  getOpsOrderState,
  queryOpsActivityLogs,
  transitionOpsOrderStatus,
  updateOpsOrderPacking,
} from "@/lib/ops-store";
import {
  isValidOpsStatus,
  type OpsPlatformSource,
} from "@/lib/ops-workflow";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const orders = await listOrdersForSession(auth.session);
  const order = orders.find((o) => o.id === id);
  if (!order) return jsonError("Order not found.", 404);

  const ops = getOpsOrderState(id);
  const lock = getActiveOrderLock(id);
  const logs = queryOpsActivityLogs({ orderId: id, limit: 100 });
  const shipments = listIndiaPostShipments().filter(
    (s) => s.order_id === id || (ops?.barcodes || []).includes(s.barcode_no)
  );

  return NextResponse.json({
    order,
    ops,
    lock,
    logs,
    shipments,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Managing Director is strictly read-only — enforce server-side
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: "status" | "packing" | "note";
    status?: string;
    packed_item_ids?: string[];
    customization_verified?: boolean;
    note?: string;
    order_number?: string;
    platform?: OpsPlatformSource;
  } | null;

  if (!body || !body.action) {
    return jsonError("Missing action ('status', 'packing', or 'note').", 400);
  }

  // NEVER trust client-provided staff names — always derive from verified session
  const staffId = auth.session.user.id;
  const staffName = auth.session.user.full_name;
  const platform: OpsPlatformSource =
    body.platform === "shopify_admin" ? "shopify_admin" : "kc_workspace";

  try {
    if (body.action === "status") {
      if (!body.status || !isValidOpsStatus(body.status)) {
        return jsonError("Invalid processing status.", 400);
      }
      const ops = transitionOpsOrderStatus({
        order_id: id,
        order_number: body.order_number,
        new_status: body.status,
        staff_id: staffId,
        staff_name: staffName,
        platform,
        note: body.note,
      });
      return NextResponse.json({ ops });
    }

    if (body.action === "packing") {
      const ops = updateOpsOrderPacking({
        order_id: id,
        order_number: body.order_number,
        packed_item_ids: body.packed_item_ids,
        customization_verified: body.customization_verified,
        staff_id: staffId,
        staff_name: staffName,
        platform,
      });
      return NextResponse.json({ ops });
    }

    if (body.action === "note") {
      if (!body.note || !body.note.trim()) {
        return jsonError("Note text is required.", 400);
      }
      const ops = addOpsOrderNote({
        order_id: id,
        order_number: body.order_number,
        text: body.note,
        staff_id: staffId,
        staff_name: staffName,
        platform,
      });
      return NextResponse.json({ ops });
    }

    return jsonError("Unsupported action.", 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Update failed";
    const isLocked = msg.startsWith("Currently being processed by ");
    return jsonError(msg, isLocked ? 423 : 400);
  }
}
