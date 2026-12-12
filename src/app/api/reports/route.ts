import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import {
  getDashboardDataForSession,
  listOrdersForSession,
} from "@/lib/data-repository";
import { buildDailyClosingReportText } from "@/lib/operations/reports";

export async function GET(request: Request) {
  const auth = await requireApiSession(["managing_director", "team_lead"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;

  const [metrics, orders] = await Promise.all([
    getDashboardDataForSession(auth.session, { dateFrom, dateTo }),
    listOrdersForSession(auth.session, { dateFrom, dateTo }),
  ]);

  const closingPreview = buildDailyClosingReportText(metrics);

  return NextResponse.json({
    metrics,
    orderCount: orders.length,
    closingPreview,
  });
}
