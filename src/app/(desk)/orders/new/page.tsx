import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function NewOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="New Orders"
      subtitle="Newly synced Shopify orders awaiting verification"
      defaultStatusFilter="new_order"
      currentUserId={session.user.id}
    />
  );
}
