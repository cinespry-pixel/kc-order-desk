import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runShopifySync, saveShopifyManualConfig } from "@/lib/data-repository";
import { shopifyConfigSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = shopifyConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid Shopify configuration", 400);
  }

  try {
    const store = await saveShopifyManualConfig(auth.session, parsed.data);

    let syncResult: { fetched: number; upserted: number; mode: string; message: string } | null =
      null;
    if (parsed.data.sync_all_previous) {
      syncResult = await runShopifySync(
        auth.session.user.id,
        "initial",
        auth.session.isDevFixture
      );
    }

    return NextResponse.json({ store, syncResult });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to save Shopify configuration",
      400
    );
  }
}
