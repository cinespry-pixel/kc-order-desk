import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getInstagramStats,
  refreshInstagramStats,
  saveInstagramConfig,
} from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";
import { instagramConfigSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";

  try {
    const stats = refresh
      ? await refreshInstagramStats(auth.session, false)
      : await getInstagramStats(auth.session);
    return NextResponse.json({ stats });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load Instagram statistics",
      500
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "creative_staff"]);
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`instagram_sync:${auth.session.user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return jsonError("Instagram refresh rate limit reached. Try again in a minute.", 429);
  }

  const body = await request.json().catch(() => ({}));
  if (body && typeof body === "object" && (body as { action?: unknown }).action === "refresh") {
    try {
      const stats = await refreshInstagramStats(auth.session, true);
      return NextResponse.json({ stats });
    } catch (err) {
      return jsonError(
        err instanceof Error ? err.message : "Instagram refresh failed",
        500
      );
    }
  }

  const parsed = instagramConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid Instagram settings", 400);
  }

  try {
    const stats = await saveInstagramConfig(auth.session, parsed.data);
    return NextResponse.json({ stats });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to save Instagram configuration",
      400
    );
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}
