import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { confirmAndFulfillShopifyOrder } from "@/lib/data-repository";
import { fulfillShopifyOrderSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = fulfillShopifyOrderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid fulfillment confirmation", 400);
  }

  try {
    const order = await confirmAndFulfillShopifyOrder(auth.session, id, parsed.data);
    return NextResponse.json({ order });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Shopify fulfillment failed", 400);
  }
}
