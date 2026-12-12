import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { testShopifyConnectionAction } from "@/lib/data-repository";

export async function POST() {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  try {
    const result = await testShopifyConnectionAction(auth.session);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Shopify test failed", 400);
  }
}
