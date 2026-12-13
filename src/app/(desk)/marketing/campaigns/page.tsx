import { redirect } from "next/navigation";
import { CampaignManagerView } from "@/components/marketing/campaign-manager-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  getMarketingGlobalControls,
  listMarketingCampaigns,
  listMarketingContactsAndSegments,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingCampaignsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [campaigns, crm, controls] = await Promise.all([
    listMarketingCampaigns(session),
    listMarketingContactsAndSegments(session),
    getMarketingGlobalControls(session),
  ]);

  return (
    <CampaignManagerView
      initialCampaigns={campaigns}
      segments={crm.segments}
      branches={controls.branches}
      userRole={session.user.role_id}
    />
  );
}
