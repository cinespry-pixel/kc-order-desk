import { redirect } from "next/navigation";
import { JourneyBuilderView } from "@/components/marketing/journey-builder-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  listMarketingContactsAndSegments,
  listMarketingFlows,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingJourneysPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [flowData, crm] = await Promise.all([
    listMarketingFlows(session),
    listMarketingContactsAndSegments(session),
  ]);

  return (
    <JourneyBuilderView
      initialFlows={flowData.flows}
      initialRuns={flowData.runs}
      contacts={crm.contacts}
      userRole={session.user.role_id}
    />
  );
}
