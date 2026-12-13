import { redirect } from "next/navigation";
import { MarketingCopilotView } from "@/components/marketing/marketing-copilot-view";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function MarketingCopilotPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return <MarketingCopilotView userRole={session.user.role_id} />;
}
