import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { getDashboardDataForSession } from "@/lib/data-repository";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;

  const metrics = await getDashboardDataForSession(auth.session, {
    dateFrom,
    dateTo,
  });

  return NextResponse.json(metrics);
}
