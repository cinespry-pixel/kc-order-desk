import { redirect } from "next/navigation";
import { OrderWorkspace } from "@/components/order-workspace";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function PaymentPendingOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session, { paymentStatus: "pending_group" }),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <OrderWorkspace
      title="Payment Pending Orders"
      subtitle="Pending, Authorized & Partial Payments"
      initialOrders={orders}
      staffMembers={staffMembers}
      pendingReasons={pendingReasons}
      userRole={session.user.role_id}
      userId={session.user.id}
      presetQuery="paymentStatus=pending_group"
    />
  );
}
