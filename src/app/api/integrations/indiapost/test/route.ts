import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  clearIndiaPostTokenCache,
  getIndiaPostEffectiveBalance,
  loginIndiaPost,
} from "@/lib/integrations/indiapost";
import { getIndiaPostConfig } from "@/lib/integrations/indiapost-store";

export async function POST() {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "managing_director"]);
  if (!auth.ok) return auth.response;

  try {
    const config = getIndiaPostConfig();
    if (!config.username || !config.password) {
      return jsonError(
        "Please enter and save your India Post username and password first.",
        400
      );
    }

    clearIndiaPostTokenCache(config);
    const tokens = await loginIndiaPost(config);

    let balance: Record<string, unknown> | null = null;
    let balanceError: string | null = null;
    if (config.custom_id && config.contract_id) {
      try {
        const res = await getIndiaPostEffectiveBalance(config);
        balance = res.data || null;
      } catch (err) {
        balanceError =
          err instanceof Error ? err.message : "Could not retrieve wallet balance";
      }
    }

    return NextResponse.json({
      ok: true,
      environment: config.environment,
      base_url: config.base_url,
      expires_at: new Date(tokens.expires_at).toISOString(),
      balance,
      balance_error: balanceError,
      message: "Authenticated with India Post Developer API successfully.",
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "India Post authentication failed",
      400
    );
  }
}
