import { redirect } from "next/navigation";
import { EmailMarketingView } from "@/components/marketing/email-marketing-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  listMarketingCampaigns,
  listMarketingContactsAndSegments,
  listMarketingProviders,
  listMarketingTemplates,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingEmailPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [templates, campaigns, crm, providers] = await Promise.all([
    listMarketingTemplates(session, "email"),
    listMarketingCampaigns(session),
    listMarketingContactsAndSegments(session),
    listMarketingProviders(session),
  ]);

  return (
    <EmailMarketingView
      initialTemplates={templates}
      initialCampaigns={campaigns.filter((c) => c.channel === "email")}
      segments={crm.segments}
      emailProviders={providers.filter((p) => p.category === "email")}
      userRole={session.user.role_id}
    />
  );
}
