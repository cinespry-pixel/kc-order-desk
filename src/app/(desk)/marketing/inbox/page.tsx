import { redirect } from "next/navigation";
import { UnifiedInboxView } from "@/components/marketing/unified-inbox-view";
import { getCurrentSession, listTeamProfiles } from "@/lib/data-repository";
import {
  listInboxThreads,
  listMarketingContactsAndSegments,
  listMarketingTemplates,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingInboxPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [inbox, crm, templates, team] = await Promise.all([
    listInboxThreads(session),
    session.user.role_id === "creative_staff"
      ? Promise.resolve({ contacts: [], segments: [] })
      : listMarketingContactsAndSegments(session),
    listMarketingTemplates(session),
    listTeamProfiles(session),
  ]);

  return (
    <UnifiedInboxView
      initialConversations={inbox.conversations}
      initialMessages={inbox.messages}
      contacts={crm.contacts}
      templates={templates}
      teamMembers={team.profiles}
      currentUserId={session.user.id}
      userRole={session.user.role_id}
    />
  );
}
