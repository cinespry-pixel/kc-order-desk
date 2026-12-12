import { redirect } from "next/navigation";
import { OrderWorkspace } from "@/components/order-workspace";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function OverdueOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session, { overdueOnly: true }),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <OrderWorkspace
      title="Overdue Orders"
      subtitle="Past 24h SLA Threshold · Priority Escalation Queue"
      initialOrders={orders}
      staffMembers={staffMembers}
      pendingReasons={pendingReasons}
      userRole={session.user.role_id}
      userId={session.user.id}
      presetQuery="overdueOnly=true"
    />
  );
}
