import { redirect } from "next/navigation";
import { AudienceCrmView } from "@/components/marketing/audience-crm-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  getMarketingGlobalControls,
  listMarketingContactsAndSegments,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingAudiencePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const [crm, controls] = await Promise.all([
    listMarketingContactsAndSegments(session),
    getMarketingGlobalControls(session),
  ]);

  return (
    <AudienceCrmView
      initialContacts={crm.contacts}
      initialSegments={crm.segments}
      branches={controls.branches}
      userRole={session.user.role_id}
    />
  );
}
