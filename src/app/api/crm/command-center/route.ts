import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import {
  computeCrmStaffAccountability,
  getChannelHealth,
  listCrmConversations,
} from "@/lib/crm-store";
import { computeUnifiedOpsMetrics } from "@/lib/ops-metrics";
import { getAllOpsOrderStates } from "@/lib/ops-store";

export async function GET() {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;

  const crm = listCrmConversations();
  const accountability = computeCrmStaffAccountability();
  const orders = await listOrdersForSession(auth.session).catch(() => []);
  const opsMetrics = computeUnifiedOpsMetrics({
    orders,
    states: getAllOpsOrderStates(),
    shipments: listIndiaPostShipments(),
  });

  return NextResponse.json({
    unread_messages: crm.counts.unread,
    waiting_customers: crm.counts.new + crm.counts.needs_attention,
    missed_calls: crm.counts.missed_calls,
    pending_follow_ups: crm.counts.follow_up,
    ai_handled: crm.counts.ai_handled,
    pending_shopify_orders: opsMetrics.unfulfilled_orders,
    overdue_orders: opsMetrics.overdue_orders,
    needs_attention_orders: opsMetrics.needs_attention_count,
    staff_activity: accountability.rows,
    channels: getChannelHealth(),
  });
}
