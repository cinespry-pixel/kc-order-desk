import { redirect } from "next/navigation";
import { InstagramAutomationView } from "@/components/marketing/instagram-automation-view";
import { getCurrentSession, getPublicStorefrontData } from "@/lib/data-repository";
import { buildMarketingCapabilityMatrix } from "@/lib/marketing/capabilities";
import {
  listInboxThreads,
  listInstagramAutomation,
  listMarketingContactsAndSegments,
  listMarketingFlows,
  listMarketingProviders,
  listSocialPosts,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingInstagramPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [ig, providers, inbox, flowsData, crm, socialPosts, storefront] =
    await Promise.all([
      listInstagramAutomation(session),
      listMarketingProviders(session),
      listInboxThreads(session),
      listMarketingFlows(session),
      listMarketingContactsAndSegments(session),
      listSocialPosts(session),
      getPublicStorefrontData(session.isDevFixture),
    ]);

  const igProvider =
    providers.find((p) => p.provider_key === "instagram_graph") || null;

  return (
    <InstagramAutomationView
      initialRules={ig.rules}
      initialLogs={ig.logs}
      igProvider={igProvider}
      initialThreads={inbox.conversations.filter((c) => c.channel === "instagram")}
      initialFlows={flowsData.flows.filter((f) => f.trigger_type.includes("instagram"))}
      contacts={crm.contacts}
      socialPosts={socialPosts.filter((p) => p.platform === "instagram")}
      products={storefront.products}
      capabilities={buildMarketingCapabilityMatrix(providers).filter(
        (c) => c.channel === "instagram"
      )}
      userRole={session.user.role_id}
    />
  );
}
