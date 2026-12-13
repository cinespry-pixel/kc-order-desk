import { redirect } from "next/navigation";
import { MarketingReportsView } from "@/components/marketing/marketing-reports-view";
import { getCurrentSession } from "@/lib/data-repository";
import { getMarketingOverviewMetrics } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingReportsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const overview = await getMarketingOverviewMetrics(session);
  return <MarketingReportsView overview={overview} userRole={session.user.role_id} />;
}
