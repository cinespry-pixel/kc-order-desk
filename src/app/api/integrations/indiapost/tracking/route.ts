import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  trackIndiaPostArticle,
  trackIndiaPostBulk,
} from "@/lib/integrations/indiapost";
import {
  getIndiaPostConfig,
  updateIndiaPostShipmentTracking,
} from "@/lib/integrations/indiapost-store";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "managing_director",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const trackingNumber = searchParams.get("number") || "";
  if (!trackingNumber.trim()) {
    return jsonError("Tracking number is required.", 400);
  }

  try {
    const config = getIndiaPostConfig();
    const result = await trackIndiaPostArticle(config, trackingNumber);
    const dataObj =
      result.data && !Array.isArray(result.data) ? result.data : undefined;
    const statusText =
      (typeof dataObj?.current_status === "string" && dataObj.current_status) ||
      (typeof dataObj?.status === "string" && dataObj.status) ||
      (typeof dataObj?.event_description === "string" && dataObj.event_description) ||
      "Tracked";
    updateIndiaPostShipmentTracking(trackingNumber, statusText);

    return NextResponse.json(result);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "India Post tracking lookup failed",
      400
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "managing_director",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as
    | { numbers?: string[] }
    | null;
  const numbers = Array.isArray(body?.numbers) ? body!.numbers : [];
  if (numbers.length === 0) {
    return jsonError("Provide at least one tracking number in `numbers`.", 400);
  }

  try {
    const config = getIndiaPostConfig();
    const result = await trackIndiaPostBulk(config, numbers);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "India Post bulk tracking failed",
      400
    );
  }
}
