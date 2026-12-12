import { redirect } from "next/navigation";
import { OrderWorkspace } from "@/components/order-workspace";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function OnHoldOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session, { internalStatus: "on_hold" }),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <OrderWorkspace
      title="On Hold Orders"
      subtitle="Blocked Orders Requiring Reason Resolution"
      initialOrders={orders}
      staffMembers={staffMembers}
      pendingReasons={pendingReasons}
      userRole={session.user.role_id}
      userId={session.user.id}
      presetQuery="internalStatus=on_hold"
    />
  );
}
