import { redirect } from "next/navigation";
import { AutomationSettingsView } from "@/components/automation-settings-view";
import { getCurrentSession, getIntegrationsAndSettings } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AutomationSettingsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const data = await getIntegrationsAndSettings(session);
  return (
    <AutomationSettingsView
      initialSchedules={data.schedules}
      initialRules={data.escalationRules}
      initialSettings={data.settings}
      userRole={session.user.role_id}
      isDevFixture={session.isDevFixture}
    />
  );
}
