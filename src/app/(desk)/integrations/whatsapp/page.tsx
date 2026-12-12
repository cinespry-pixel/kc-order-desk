import { redirect } from "next/navigation";
import { WhatsAppIntegrationView } from "@/components/whatsapp-integration-view";
import { getCurrentSession, getIntegrationsAndSettings } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function WhatsAppIntegrationPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const data = await getIntegrationsAndSettings(session);
  return (
    <WhatsAppIntegrationView
      initialRecipients={data.recipients}
      templates={data.templates}
      initialDryRun={data.settings.whatsapp_config.dry_run}
      apiVersion={data.settings.whatsapp_config.api_version}
      userRole={session.user.role_id}
    />
  );
}
