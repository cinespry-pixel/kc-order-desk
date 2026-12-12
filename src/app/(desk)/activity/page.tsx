import { redirect } from "next/navigation";
import { ActivityLogsView } from "@/components/activity-logs-view";
import {
  getCurrentSession,
  getIntegrationsAndSettings,
  listAuditLogs,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [auditLogs, integrations] = await Promise.all([
    listAuditLogs(session, 100),
    getIntegrationsAndSettings(session),
  ]);

  return (
    <ActivityLogsView
      auditLogs={auditLogs}
      syncLogs={integrations.syncLogs}
      webhookEvents={integrations.webhookEvents}
      escalationHistory={integrations.escalationHistory}
    />
  );
}
