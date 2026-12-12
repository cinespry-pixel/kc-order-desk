import { redirect } from "next/navigation";
import { TeamChatView } from "@/components/team-chat-view";
import {
  getCurrentSession,
  listChatMessages,
  listTeamProfiles,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function TeamChatPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [{ profiles }, initialMessages] = await Promise.all([
    listTeamProfiles(session),
    listChatMessages(session, "general"),
  ]);

  return (
    <TeamChatView
      user={session.user}
      profiles={profiles}
      initialMessages={initialMessages}
    />
  );
}
