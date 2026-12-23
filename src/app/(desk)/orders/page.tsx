import { redirect } from "next/navigation";
import { OpsOrdersBoard } from "@/components/ops-orders-board";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AllOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const sp = await searchParams;

  return (
    <OpsOrdersBoard
      title="All Orders"
      subtitle="Unified Shopify order ledger with smart processing stages, locks & packing verification"
      defaultStatusFilter={sp.status || ""}
      initialSearch={sp.search || ""}
      currentUserId={session.user.id}
    />
  );
}
