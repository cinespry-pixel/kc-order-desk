import { redirect } from "next/navigation";
import { ShopifyIntegrationView } from "@/components/shopify-integration-view";
import { getCurrentSession, getIntegrationsAndSettings } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ShopifyIntegrationPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const data = await getIntegrationsAndSettings(session);
  return (
    <ShopifyIntegrationView
      initialStore={data.shopifyStore}
      initialSyncLogs={data.syncLogs}
      initialWebhooks={data.webhookEvents.filter((w) => w.provider === "shopify")}
      userRole={session.user.role_id}
      isDevFixture={session.isDevFixture}
    />
  );
}
