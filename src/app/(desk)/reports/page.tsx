import { redirect } from "next/navigation";
import { ReportsView } from "@/components/reports-view";
import { getCurrentSession, getDashboardDataForSession } from "@/lib/data-repository";
import { buildDailyClosingReportText } from "@/lib/operations/reports";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const metrics = await getDashboardDataForSession(session);
  const preview = buildDailyClosingReportText(metrics);

  return (
    <ReportsView
      initialMetrics={metrics}
      initialPreview={preview}
      userRole={session.user.role_id}
    />
  );
}
