import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import {
  getDashboardDataForSession,
  listOrdersForSession,
  listPendingReasons,
} from "@/lib/data-repository";
import {
  generateOrdersCsv,
  generateOrdersExcelBuffer,
} from "@/lib/operations/reports";

export async function GET(request: Request) {
  const auth = await requireApiSession(["managing_director", "team_lead"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;

  const [orders, metrics, pendingReasons] = await Promise.all([
    listOrdersForSession(auth.session, { dateFrom, dateTo }),
    getDashboardDataForSession(auth.session, { dateFrom, dateTo }),
    listPendingReasons(auth.session),
  ]);

  const filenameDate = metrics.business_date_ist;

  if (format === "xlsx") {
    const buffer = await generateOrdersExcelBuffer(orders, metrics, pendingReasons);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="kc-order-desk-${filenameDate}.xlsx"`,
      },
    });
  }

  const csv = generateOrdersCsv(orders, pendingReasons);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kc-order-desk-${filenameDate}.csv"`,
    },
  });
}
