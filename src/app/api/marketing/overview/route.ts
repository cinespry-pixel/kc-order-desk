import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getMarketingOverviewMetrics,
  saveMarketingGlobalControls,
} from "@/lib/marketing/store";
import { globalControlsSchema } from "@/lib/marketing/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  try {
    const overview = await getMarketingOverviewMetrics(auth.session, {
      branch: searchParams.get("branch") || undefined,
      channel: searchParams.get("channel") || undefined,
    });
    return NextResponse.json(overview);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load overview", 500);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const parsed = globalControlsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid controls payload", 400);
  }
  try {
    const controls = await saveMarketingGlobalControls(auth.session, parsed.data);
    return NextResponse.json({ controls });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Update failed", 400);
  }
}
