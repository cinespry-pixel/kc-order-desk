import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-helpers";
import { isDevFixtureMode, lookupCustomerOrderStatus } from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";
import { customerTrackOrderSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "track-client";
  const rl = checkRateLimit(`shop_track:${ip}`, 25, 60_000);
  if (!rl.allowed) {
    return jsonError("Too many tracking lookups. Wait a moment.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = customerTrackOrderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid lookup fields", 400);
  }

  try {
    const order = await lookupCustomerOrderStatus(
      isDevFixtureMode(),
      parsed.data.order_number,
      parsed.data.contact
    );
    if (!order) {
      return jsonError("No matching order found for that order number & contact.", 404);
    }
    return NextResponse.json({ order });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Order tracking lookup failed",
      500
    );
  }
}
