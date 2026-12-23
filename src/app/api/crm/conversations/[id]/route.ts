import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import {
  addCrmReply,
  getCrmConversation,
  updateCrmConversationMeta,
  type CrmConversationStatus,
} from "@/lib/crm-store";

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
  const { conversation, lock } = getCrmConversation(id);
  if (!conversation) return jsonError("Conversation not found.", 404);

  // Match real Shopify orders by phone or email
  const allOrders = await listOrdersForSession(auth.session).catch(() => []);
  const phoneDigits = (conversation.customer_phone || "").replace(/\D/g, "").slice(-10);
  const emailLower = (conversation.customer_email || "").toLowerCase();

  const matchedOrders = allOrders
    .filter((o) => {
      const op = (o.customer_phone || "").replace(/\D/g, "").slice(-10);
      const oe = (o.customer_email || "").toLowerCase();
      return (phoneDigits.length === 10 && op === phoneDigits) || (emailLower && oe === emailLower);
    })
    .slice(0, 10);

  const orderIds = new Set(matchedOrders.map((o) => o.id));
  const matchedShipments = listIndiaPostShipments().filter(
    (s) => s.order_id && orderIds.has(s.order_id)
  );

  return NextResponse.json({
    conversation,
    lock,
    matched_orders: matchedOrders,
    matched_shipments: matchedShipments,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Managing Director is strictly read-only
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: "reply" | "note" | "meta";
    text?: string;
    status?: CrmConversationStatus;
    tags?: string[];
    follow_up_at?: string | null;
    unread_count?: number;
  } | null;

  if (!body?.action) return jsonError("Missing action.", 400);

  try {
    if (body.action === "reply" || body.action === "note") {
      if (!body.text || !body.text.trim()) {
        return jsonError("Message text is required.", 400);
      }
      const conversation = addCrmReply({
        conversation_id: id,
        text: body.text,
        is_internal_note: body.action === "note",
        actor_type: "staff",
        actor_id: auth.session.user.id,
        actor_name: auth.session.user.full_name,
      });
      return NextResponse.json({ conversation });
    }

    if (body.action === "meta") {
      const conversation = updateCrmConversationMeta({
        conversation_id: id,
        staff_id: auth.session.user.id,
        staff_name: auth.session.user.full_name,
        status: body.status,
        tags: body.tags,
        follow_up_at: body.follow_up_at,
        unread_count: body.unread_count,
      });
      return NextResponse.json({ conversation });
    }

    return jsonError("Unsupported action.", 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Update failed";
    return jsonError(msg, msg.includes("Currently being replied to") ? 423 : 400);
  }
}
