import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function PackingOrdersPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="Packing"
      subtitle="Orders currently being packed and item-verified"
      defaultStatusFilter="packing"
      currentUserId={session.user.id}
    />
  );
}
