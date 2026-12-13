import { redirect } from "next/navigation";
import { MarketingOverviewView } from "@/components/marketing/marketing-overview-view";
import { getCurrentSession } from "@/lib/data-repository";
import { getMarketingOverviewMetrics } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingOverviewPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const overview = await getMarketingOverviewMetrics(session);
  return <MarketingOverviewView initialOverview={overview} userRole={session.user.role_id} />;
}
