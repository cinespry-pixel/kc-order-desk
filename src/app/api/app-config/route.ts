import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  getCustomerAppConfig,
  isDevFixtureMode,
  saveCustomerAppConfig,
} from "@/lib/data-repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { customerAppConfigSchema } from "@/lib/validation";

export async function GET() {
  try {
    const config = await getCustomerAppConfig(isDevFixtureMode());
    return NextResponse.json(
      { config },
      {
        headers: {
          "Cache-Control": "no-store, must-revalidate",
        },
      }
    );
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load app config",
      500
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = customerAppConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid customer app configuration",
      400
    );
  }

  try {
    const cleaned = {
      ...parsed.data,
      banners: parsed.data.banners.map((b) => ({
        ...b,
        image_url: b.image_url || null,
      })),
      curated_products: parsed.data.curated_products?.map((p) => ({
        ...p,
        image_url: p.image_url || null,
        variants: p.variants.map((v) => ({
          ...v,
          sku: v.sku || null,
          compare_at_price: v.compare_at_price ?? null,
          inventory_quantity: v.inventory_quantity ?? null,
        })),
      })),
    };

    const config = await saveCustomerAppConfig(auth.session, cleaned);

    // Best-effort Realtime broadcast so open Customer & Admin shells refresh in <1s
    const admin = createSupabaseAdminClient();
    if (admin) {
      const ch = admin.channel("kc-app-live");
      await ch.send({
        type: "broadcast",
        event: "app_config_updated",
        payload: { config_version: config.config_version, updated_at: config.updated_at },
      });
      await admin.removeChannel(ch);
    }

    return NextResponse.json({ config });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to publish app configuration",
      400
    );
  }
}

export async function POST(request: Request) {
  return PATCH(request);
}
