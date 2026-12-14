import { redirect } from "next/navigation";
import { WhatsAppAutomationView } from "@/components/marketing/whatsapp-automation-view";
import { getCurrentSession, getPublicStorefrontData } from "@/lib/data-repository";
import { buildMarketingCapabilityMatrix } from "@/lib/marketing/capabilities";
import {
  getMarketingOverviewMetrics,
  listInboxThreads,
  listMarketingCampaigns,
  listMarketingContactsAndSegments,
  listMarketingFlows,
  listMarketingProviders,
  listMarketingTemplates,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingWhatsAppPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const [
    templates,
    providers,
    inbox,
    campaigns,
    flowsData,
    crm,
    overview,
    storefront,
  ] = await Promise.all([
    listMarketingTemplates(session, "whatsapp"),
    listMarketingProviders(session),
    listInboxThreads(session),
    listMarketingCampaigns(session),
    listMarketingFlows(session),
    listMarketingContactsAndSegments(session),
    getMarketingOverviewMetrics(session),
    getPublicStorefrontData(session.isDevFixture),
  ]);

  const waProvider =
    providers.find((p) => p.provider_key === "whatsapp_cloud") || null;

  return (
    <WhatsAppAutomationView
      initialTemplates={templates}
      waProvider={waProvider}
      initialThreads={inbox.conversations.filter((c) => c.channel === "whatsapp")}
      initialMessages={inbox.messages}
      initialCampaigns={campaigns.filter(
        (c) => c.channel === "whatsapp" || c.channel === "multi"
      )}
      initialFlows={flowsData.flows.filter(
        (f) => f.trigger_type.includes("whatsapp") || f.trigger_type.includes("shopify")
      )}
      contacts={crm.contacts}
      segments={crm.segments}
      products={storefront.products}
      overview={overview}
      capabilities={buildMarketingCapabilityMatrix(providers).filter(
        (c) => c.channel === "whatsapp"
      )}
      userRole={session.user.role_id}
    />
  );
}
