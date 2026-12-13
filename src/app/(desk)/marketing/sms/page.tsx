import { redirect } from "next/navigation";
import { SmsMarketingView } from "@/components/marketing/sms-marketing-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  listMarketingContactsAndSegments,
  listMarketingProviders,
  listMarketingTemplates,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingSmsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [templates, crm, providers] = await Promise.all([
    listMarketingTemplates(session, "sms"),
    listMarketingContactsAndSegments(session),
    listMarketingProviders(session),
  ]);

  return (
    <SmsMarketingView
      initialTemplates={templates}
      segments={crm.segments}
      smsProviders={providers.filter((p) => p.category === "sms")}
      userRole={session.user.role_id}
    />
  );
}
