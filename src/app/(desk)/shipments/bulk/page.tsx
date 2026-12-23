import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function BulkDispatchPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="Bulk Dispatch"
      subtitle="Orders staged at Ready to Dispatch for high-speed India Post booking & manifest export"
      defaultStatusFilter="ready_to_dispatch"
      currentUserId={session.user.id}
    />
  );
}
