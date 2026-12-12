import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const orders = await listOrdersForSession(auth.session, {
    search: searchParams.get("search") || undefined,
    internalStatus: searchParams.get("internalStatus") || undefined,
    paymentStatus: searchParams.get("paymentStatus") || undefined,
    fulfillmentStatus: searchParams.get("fulfillmentStatus") || undefined,
    assignedStaffId: searchParams.get("assignedStaffId") || undefined,
    priority: searchParams.get("priority") || undefined,
    overdueOnly: searchParams.get("overdueOnly") === "true",
    dateFrom: searchParams.get("dateFrom") || undefined,
    dateTo: searchParams.get("dateTo") || undefined,
  });

  return NextResponse.json({ orders });
}
