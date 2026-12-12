import { redirect } from "next/navigation";
import { NotificationsView } from "@/components/notifications-view";
import { getCurrentSession, getIntegrationsAndSettings } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const data = await getIntegrationsAndSettings(session);
  const queue =
    session.user.role_id === "staff"
      ? data.queue.filter((q) => {
          const rec = data.recipients.find((r) => r.id === q.recipient_id);
          return rec?.profile_id === session.user.id;
        })
      : data.queue;

  const escalations =
    session.user.role_id === "staff"
      ? data.escalationHistory.filter((e) => e.staff_id === session.user.id)
      : data.escalationHistory;

  return (
    <NotificationsView
      initialQueue={queue}
      initialEscalations={escalations}
      userRole={session.user.role_id}
      dryRun={data.settings.whatsapp_config.dry_run}
    />
  );
}
