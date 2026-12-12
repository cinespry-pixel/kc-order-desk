import { redirect } from "next/navigation";
import { StaffWorkspaceView } from "@/components/staff-workspace-view";
import {
  getCurrentSession,
  listOrdersForSession,
  listPendingReasons,
  listStaffMembers,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const [orders, staffMembers, pendingReasons] = await Promise.all([
    listOrdersForSession(session),
    listStaffMembers(session),
    listPendingReasons(session),
  ]);

  return (
    <StaffWorkspaceView
      user={session.user}
      staffMembers={staffMembers}
      initialOrders={orders}
      pendingReasons={pendingReasons}
    />
  );
}
