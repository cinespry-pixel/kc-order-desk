import { redirect } from "next/navigation";
import { InstagramAutomationView } from "@/components/marketing/instagram-automation-view";
import { getCurrentSession } from "@/lib/data-repository";
import { listInstagramAutomation, listMarketingProviders } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingInstagramPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [ig, providers] = await Promise.all([
    listInstagramAutomation(session),
    listMarketingProviders(session),
  ]);
  const igProvider =
    providers.find((p) => p.provider_key === "instagram_graph") || null;

  return (
    <InstagramAutomationView
      initialRules={ig.rules}
      initialLogs={ig.logs}
      igProvider={igProvider}
      userRole={session.user.role_id}
    />
  );
}
