import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import { computeUnifiedOpsMetrics } from "@/lib/ops-metrics";
import { getAllOpsOrderStates } from "@/lib/ops-store";

export async function GET() {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const orders = await listOrdersForSession(auth.session);
  const states = getAllOpsOrderStates();
  const shipments = listIndiaPostShipments();

  const metrics = computeUnifiedOpsMetrics({ orders, states, shipments });
  return NextResponse.json({ metrics, calculated_at: new Date().toISOString() });
}
