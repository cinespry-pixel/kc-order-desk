import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  createMarketingCampaign,
  listMarketingCampaigns,
  mutateMarketingCampaign,
  simulateMarketingCampaign,
} from "@/lib/marketing/store";
import { campaignCreateSchema, campaignMutateSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const campaigns = await listMarketingCampaigns(auth.session);
    return NextResponse.json({ campaigns });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load campaigns", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "creative_staff"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && (body as { simulate_only?: unknown }).simulate_only) {
    const parsedSim = campaignCreateSchema.safeParse(body);
    if (!parsedSim.success) {
      return jsonError(parsedSim.error.issues[0]?.message || "Invalid simulation parameters", 400);
    }
    const simulation = await simulateMarketingCampaign(auth.session, parsedSim.data);
    return NextResponse.json({ simulation });
  }

  const parsed = campaignCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid campaign fields", 400);
  }
  try {
    const campaign = await createMarketingCampaign(auth.session, parsed.data);
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create campaign", 400);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = campaignMutateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid campaign mutation", 400);
  }
  try {
    const result = await mutateMarketingCampaign(
      auth.session,
      parsed.data.id,
      parsed.data.action
    );
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Campaign update failed", 400);
  }
}
