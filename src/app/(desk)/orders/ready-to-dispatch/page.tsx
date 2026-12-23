import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ReadyToDispatchPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="Ready to Dispatch"
      subtitle="Packed orders ready for India Post booking and PDF shipping labels"
      defaultStatusFilter="ready_to_dispatch"
      currentUserId={session.user.id}
    />
  );
}
