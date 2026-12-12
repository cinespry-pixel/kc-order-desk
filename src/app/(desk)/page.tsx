import { DashboardView } from "@/components/dashboard-view";
import { getCurrentSession, getDashboardDataForSession } from "@/lib/data-repository";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const metrics = await getDashboardDataForSession(session);
  return <DashboardView initialMetrics={metrics} userRole={session.user.role_id} />;
}
