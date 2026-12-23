import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { computeStaffPerformance } from "@/lib/ops-store";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;
  const format = searchParams.get("format");

  const rows = computeStaffPerformance({ dateFrom, dateTo });

  if (format === "csv") {
    const header = [
      "Staff Name",
      "Role/Title",
      "Active",
      "Orders Verified",
      "Orders Packed",
      "Shipments Booked",
      "Orders Dispatched",
      "Issues Resolved",
      "Failed Operations",
      "Total Unique Orders",
      "Total Actions",
    ].join(",");
    const lines = rows.map((r) =>
      [
        `"${r.staff_name.replace(/"/g, '""')}"`,
        `"${r.title.replace(/"/g, '""')}"`,
        r.is_active ? "Yes" : "No",
        r.orders_verified,
        r.orders_packed,
        r.shipments_booked,
        r.orders_dispatched,
        r.issues_resolved,
        r.failed_operations,
        r.total_unique_orders,
        r.total_actions,
      ].join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="kc-staff-performance.csv"`,
      },
    });
  }

  return NextResponse.json({ rows, dateFrom, dateTo });
}
