import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { getIntegrationsAndSettings } from "@/lib/data-repository";
import {
  getMaskedIndiaPostConfig,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";
import {
  listActiveLocks,
  listFailedShopifyRetries,
  listOpsStaff,
  queryOpsActivityLogs,
} from "@/lib/ops-store";

export async function GET() {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;

  const integrations = await getIntegrationsAndSettings(auth.session).catch(() => null);
  const ipConfig = getMaskedIndiaPostConfig();
  const shipments = listIndiaPostShipments();
  const locks = listActiveLocks();
  const retries = listFailedShopifyRetries();
  const staff = listOpsStaff();
  const recentLogs = queryOpsActivityLogs({ limit: 15 });

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    shopify: {
      connected: Boolean(
        integrations?.shopifyStore?.shop_domain &&
          (integrations?.shopifyStore?.has_admin_token ||
            integrations?.shopifyStore?.has_client_secret)
      ),
      shop_domain: integrations?.shopifyStore?.shop_domain || null,
      api_version: integrations?.shopifyStore?.api_version || null,
      last_sync_at: integrations?.shopifyStore?.last_sync_at || null,
      last_health_status: integrations?.shopifyStore?.last_health_status || "not_configured",
    },
    indiapost: {
      configured: ipConfig.is_configured,
      environment: ipConfig.environment,
      base_url: ipConfig.base_url,
      custom_id: ipConfig.custom_id || null,
      contract_id: ipConfig.contract_id || null,
      source_office_id: ipConfig.sender.source_office_id || null,
      total_shipments_booked: shipments.length,
    },
    operations: {
      active_locks_count: locks.length,
      active_locks: locks,
      failed_shopify_retries_count: retries.length,
      failed_shopify_retries: retries,
      staff_accounts_count: staff.length,
      active_staff_count: staff.filter((s) => s.is_active).length,
      recent_activity_count: recentLogs.length,
    },
  });
}
