import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getIntegrationsAndSettings,
  runShopifyLiveSyncIfDue,
} from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const data = await getIntegrationsAndSettings(auth.session);
    return NextResponse.json({
      auto_live_sync: data.shopifyStore?.auto_live_sync ?? true,
      sync_interval_seconds: data.shopifyStore?.sync_interval_seconds ?? 45,
      last_sync_at: data.shopifyStore?.last_sync_at || null,
      is_connected: Boolean(data.shopifyStore?.is_connected),
      last_health_status: data.shopifyStore?.last_health_status || "unconfigured",
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to inspect live sync state",
      500
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`shopify_live_sync:${auth.session.user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return jsonError("Live sync rate limit reached", 429);
  }

  const body = await request.json().catch(() => ({}));
  const forceRequested =
    Boolean(body && typeof body === "object" && (body as { force?: unknown }).force) &&
    auth.session.user.role_id === "team_lead";

  try {
    const result = await runShopifyLiveSyncIfDue(
      forceRequested ? auth.session.user.id : null,
      auth.session.isDevFixture,
      forceRequested
    );
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Live Shopify sync failed",
      500
    );
  }
}
