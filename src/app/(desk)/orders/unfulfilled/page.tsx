import { redirect } from "next/navigation";
import { OrderWorkspace } from "@/components/order-workspace";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function UnfulfilledOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session, { fulfillmentStatus: "unfulfilled_group" }),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <OrderWorkspace
      title="Unfulfilled Orders"
      subtitle="Shopify Unfulfilled & Partial Fulfillment Queue"
      initialOrders={orders}
      staffMembers={staffMembers}
      pendingReasons={pendingReasons}
      userRole={session.user.role_id}
      userId={session.user.id}
      presetQuery="fulfillmentStatus=unfulfilled_group"
    />
  );
}
