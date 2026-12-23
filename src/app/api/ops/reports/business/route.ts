import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import { getAllOpsOrderStates } from "@/lib/ops-store";
import { getIstDateKey } from "@/lib/ops-workflow";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";
  const format = searchParams.get("format");

  const orders = await listOrdersForSession(auth.session);
  const shipments = listIndiaPostShipments();
  const states = getAllOpsOrderStates();

  const filteredOrders = orders.filter((o) => {
    const dk = getIstDateKey(o.shopify_created_at);
    if (dateFrom && dk < dateFrom) return false;
    if (dateTo && dk > dateTo) return false;
    return true;
  });

  const filteredShipments = shipments.filter((s) => {
    const dk = getIstDateKey(s.created_at);
    if (dateFrom && dk < dateFrom) return false;
    if (dateTo && dk > dateTo) return false;
    return true;
  });

  const now = Date.now();
  const pendingAging = {
    under_24h: 0,
    h24_to_48h: 0,
    h48_to_72h: 0,
    over_72h: 0,
  };
  for (const o of filteredOrders) {
    if (o.shopify_fulfillment_status === "fulfilled") continue;
    const hrs = (now - new Date(o.shopify_created_at).getTime()) / 3600000;
    if (hrs < 24) pendingAging.under_24h++;
    else if (hrs < 48) pendingAging.h24_to_48h++;
    else if (hrs < 72) pendingAging.h48_to_72h++;
    else pendingAging.over_72h++;
  }

  const totalShippingCost = filteredShipments.reduce(
    (sum, s) => sum + Number(s.calculated_tariff || 0),
    0
  );
  const avgShippingCost =
    filteredShipments.length > 0 ? totalShippingCost / filteredShipments.length : 0;

  const returnedCount = filteredOrders.filter(
    (o) => states[o.id]?.processing_status === "returned"
  ).length;
  const failedCount = filteredOrders.filter(
    (o) => states[o.id]?.processing_status === "delivery_failed"
  ).length;
  const paymentPendingAmount = filteredOrders
    .filter(
      (o) =>
        o.shopify_payment_status === "pending" ||
        o.shopify_payment_status === "partially_paid"
    )
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

  const summary = {
    total_orders: filteredOrders.length,
    total_order_value: filteredOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0),
    payment_pending_count: filteredOrders.filter(
      (o) =>
        o.shopify_payment_status === "pending" ||
        o.shopify_payment_status === "partially_paid"
    ).length,
    payment_pending_amount: paymentPendingAmount,
    dispatched_shipments: filteredShipments.length,
    total_shipping_cost: Number(totalShippingCost.toFixed(2)),
    avg_shipping_cost: Number(avgShippingCost.toFixed(2)),
    delivered_count: filteredOrders.filter(
      (o) => states[o.id]?.processing_status === "delivered"
    ).length,
    returned_count: returnedCount,
    failed_shipments_count: failedCount,
    pending_aging: pendingAging,
  };

  if (format === "csv") {
    const rows = [
      ["Metric", "Value"],
      ["Total Orders", summary.total_orders],
      ["Total Order Value (INR)", summary.total_order_value],
      ["Payment Pending Orders", summary.payment_pending_count],
      ["Payment Pending Amount (INR)", summary.payment_pending_amount],
      ["India Post Shipments", summary.dispatched_shipments],
      ["Total Shipping Cost (INR)", summary.total_shipping_cost],
      ["Average Shipping Cost (INR)", summary.avg_shipping_cost],
      ["Delivered Orders", summary.delivered_count],
      ["Returned Shipments", summary.returned_count],
      ["Failed Shipments", summary.failed_shipments_count],
      ["Aging < 24h", pendingAging.under_24h],
      ["Aging 24-48h", pendingAging.h24_to_48h],
      ["Aging 48-72h", pendingAging.h48_to_72h],
      ["Aging > 72h", pendingAging.over_72h],
    ];
    return new NextResponse(rows.map((r) => r.join(",")).join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="kc-business-report.csv"`,
      },
    });
  }

  return NextResponse.json({ summary, dateFrom, dateTo });
}
