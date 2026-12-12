import { redirect } from "next/navigation";
import { OrderWorkspace } from "@/components/order-workspace";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AllOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const sp = await searchParams;

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <OrderWorkspace
      title="All Orders"
      subtitle="Master Ecommerce Ledger"
      initialOrders={orders}
      staffMembers={staffMembers}
      pendingReasons={pendingReasons}
      userRole={session.user.role_id}
      userId={session.user.id}
      initialSearch={sp.search || ""}
    />
  );
}
