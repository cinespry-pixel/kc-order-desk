import { redirect } from "next/navigation";
import { WhatsAppAutomationView } from "@/components/marketing/whatsapp-automation-view";
import { getCurrentSession } from "@/lib/data-repository";
import { listMarketingProviders, listMarketingTemplates } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingWhatsAppPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");

  const [templates, providers] = await Promise.all([
    listMarketingTemplates(session, "whatsapp"),
    listMarketingProviders(session),
  ]);
  const waProvider =
    providers.find((p) => p.provider_key === "whatsapp_cloud") || null;

  return (
    <WhatsAppAutomationView
      initialTemplates={templates}
      waProvider={waProvider}
      userRole={session.user.role_id}
    />
  );
}
