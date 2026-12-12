import { redirect } from "next/navigation";
import { TeamChatView } from "@/components/team-chat-view";
import {
  getChatSidebarMetadata,
  getCurrentSession,
  listChatMessages,
  listTeamProfiles,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function TeamChatPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [{ profiles }, initialMessages, sidebarMeta] = await Promise.all([
    listTeamProfiles(session),
    listChatMessages(session, "general"),
    getChatSidebarMetadata(session),
  ]);

  return (
    <TeamChatView
      user={session.user}
      profiles={profiles}
      initialMessages={initialMessages}
      initialMeta={sidebarMeta}
    />
  );
}
