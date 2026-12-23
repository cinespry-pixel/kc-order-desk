import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ReturnsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="Returns & RTO"
      subtitle="Returned shipments and RTO orders requiring inspection"
      defaultStatusFilter="returned"
      currentUserId={session.user.id}
    />
  );
}
