import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runShopifySync } from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";

const syncBodySchema = z.object({
  sync_type: z.enum(["initial", "incremental", "manual", "webhook_recovery"]).default("manual"),
});

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`shopify_sync:${auth.session.user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return jsonError("Sync rate limit exceeded. Wait a moment.", 429);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = syncBodySchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid sync type", 400);

  try {
    const result = await runShopifySync(
      auth.session.user.id,
      parsed.data.sync_type,
      auth.session.isDevFixture
    );
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Shopify sync failed", 500);
  }
}
