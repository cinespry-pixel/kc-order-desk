import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import { getIstDateKey } from "@/lib/ops-workflow";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") || getIstDateKey(new Date());
  const format = searchParams.get("format");

  const shipments = listIndiaPostShipments().filter(
    (s) => getIstDateKey(s.created_at) === date
  );

  const totalWeight = shipments.reduce((sum, s) => sum + Number(s.physical_weight || 0), 0);
  const totalTariff = shipments.reduce((sum, s) => sum + Number(s.calculated_tariff || 0), 0);
  const totalCod = shipments.reduce((sum, s) => sum + Number(s.cod_amount || 0), 0);

  if (format === "csv") {
    const header = [
      "S.No",
      "Barcode",
      "Order #",
      "Receiver Name",
      "City",
      "PIN Code",
      "Mobile",
      "Service",
      "Weight (g)",
      "Tariff (INR)",
      "COD (INR)",
      "Shopify Fulfilled",
      "Status",
    ].join(",");
    const lines = shipments.map((s, idx) =>
      [
        idx + 1,
        s.barcode_no,
        s.order_number || "",
        `"${s.receiver_name.replace(/"/g, '""')}"`,
        `"${s.receiver_city.replace(/"/g, '""')}"`,
        s.receiver_pincode,
        s.receiver_mobile_no,
        s.article_type,
        s.physical_weight,
        s.calculated_tariff ?? "",
        s.cod_amount ?? 0,
        s.shopify_fulfilled ? "Yes" : "No",
        s.tracking_status || "Booked",
      ].join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="indiapost-manifest-${date}.csv"`,
      },
    });
  }

  return NextResponse.json({
    date,
    count: shipments.length,
    total_weight_grams: totalWeight,
    total_tariff_inr: totalTariff,
    total_cod_inr: totalCod,
    shipments,
  });
}
