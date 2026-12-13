import { redirect } from "next/navigation";
import { MarketingLogsView } from "@/components/marketing/marketing-logs-view";
import { getCurrentSession } from "@/lib/data-repository";
import { listMarketingApiLogs } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingLogsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const logs = await listMarketingApiLogs(session);
  return <MarketingLogsView initialLogs={logs} userRole={session.user.role_id} />;
}
