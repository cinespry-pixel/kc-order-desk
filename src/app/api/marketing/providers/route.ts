import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getIntegrationDoctorDiagnostics,
  getMarketingGlobalControls,
  listMarketingProviders,
  saveMarketingGlobalControls,
  saveOrTestMarketingProvider,
} from "@/lib/marketing/store";
import { globalControlsSchema, providerConfigSaveSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const [providers, controls, diagnostics] = await Promise.all([
      listMarketingProviders(auth.session),
      getMarketingGlobalControls(auth.session),
      getIntegrationDoctorDiagnostics(auth.session),
    ]);
    return NextResponse.json({ providers, controls, diagnostics });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load providers", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    ("emergency_stop" in body ||
      "daily_spend_limit_inr" in body ||
      "attribution_window_days" in body ||
      "branches" in body)
  ) {
    const parsedCtrl = globalControlsSchema.safeParse(body);
    if (!parsedCtrl.success) {
      return jsonError(parsedCtrl.error.issues[0]?.message || "Invalid global controls", 400);
    }
    const controls = await saveMarketingGlobalControls(auth.session, parsedCtrl.data);
    const diagnostics = await getIntegrationDoctorDiagnostics(auth.session);
    return NextResponse.json({ controls, diagnostics });
  }

  const parsed = providerConfigSaveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid provider config", 400);
  }

  try {
    const result = await saveOrTestMarketingProvider(auth.session, parsed.data);
    const diagnostics = await getIntegrationDoctorDiagnostics(auth.session);
    return NextResponse.json({ ...result, diagnostics });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Provider action failed", 400);
  }
}
