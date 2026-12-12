import { DashboardView } from "@/components/dashboard-view";
import {
  getCurrentSession,
  getDashboardDataForSession,
  getInstagramStats,
} from "@/lib/data-repository";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const [metrics, instagramStats] = await Promise.all([
    getDashboardDataForSession(session),
    getInstagramStats(session),
  ]);
  return (
    <DashboardView
      initialMetrics={metrics}
      initialInstagramStats={instagramStats}
      userRole={session.user.role_id}
    />
  );
}
