import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import {
  computeCrmStaffAccountability,
  listCrmActivityLogs,
} from "@/lib/crm-store";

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

  const stats = computeCrmStaffAccountability({ dateFrom, dateTo });
  const logs = listCrmActivityLogs({ dateFrom, dateTo, limit: 150 });

  if (format === "csv") {
    const header = "Staff,Handled,Resolved,Avg First Response (s),Follow-ups,Total Actions";
    const lines = stats.rows.map((r) =>
      [
        r.staff_name,
        r.conversations_handled,
        r.unique_enquiries_resolved,
        r.avg_first_response_sec ?? "",
        r.follow_ups_completed,
        r.total_actions,
      ].join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="kc-crm-accountability.csv"',
      },
    });
  }

  return NextResponse.json({ ...stats, logs });
}
