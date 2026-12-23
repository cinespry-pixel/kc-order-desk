import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { queryOpsActivityLogs } from "@/lib/ops-store";
import type { OpsPlatformSource } from "@/lib/ops-workflow";

/** Read-only immutable activity logs (no DELETE/PATCH/PUT exposed). */
export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const logs = queryOpsActivityLogs({
    orderId: searchParams.get("orderId") || undefined,
    staffId: searchParams.get("staffId") || undefined,
    platform: (searchParams.get("platform") as OpsPlatformSource) || undefined,
    status: (searchParams.get("status") as "success" | "failure") || undefined,
    dateFrom: searchParams.get("dateFrom") || undefined,
    dateTo: searchParams.get("dateTo") || undefined,
    search: searchParams.get("search") || undefined,
    limit: Math.min(1000, Number(searchParams.get("limit") || 300)),
  });

  return NextResponse.json({ logs });
}
