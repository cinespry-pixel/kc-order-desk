import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  listMarketingFlows,
  runOrSimulateFlow,
  saveMarketingFlow,
} from "@/lib/marketing/store";
import { flowSaveSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const data = await listMarketingFlows(auth.session);
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load flows", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = flowSaveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid flow definition", 400);
  }
  try {
    const flow = await saveMarketingFlow(auth.session, {
      ...parsed.data,
      description: parsed.data.description || null,
      goal_type: parsed.data.goal_type || null,
    });
    return NextResponse.json({ flow }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save flow", 400);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    flow_id?: string;
    contact_id?: string | null;
    is_dry_run?: boolean;
  };
  if (!body.flow_id) return jsonError("flow_id is required", 400);
  try {
    const run = await runOrSimulateFlow(
      auth.session,
      body.flow_id,
      body.contact_id,
      body.is_dry_run !== false
    );
    return NextResponse.json({ run });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Flow execution failed", 400);
  }
}
