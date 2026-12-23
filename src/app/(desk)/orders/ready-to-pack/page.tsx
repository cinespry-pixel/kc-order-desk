import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ReadyToPackPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <OpsOrdersBoard
      title="Ready to Pack"
      subtitle="Verified orders cleared for packing"
      defaultStatusFilter="ready_to_pack"
      currentUserId={session.user.id}
    />
  );
}
