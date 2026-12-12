import { redirect } from "next/navigation";
import { TeamManagementView } from "@/components/team-management-view";
import { getCurrentSession, listTeamProfiles } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const { profiles, staffMembers } = await listTeamProfiles(session);
  return (
    <TeamManagementView
      initialProfiles={profiles}
      initialStaff={staffMembers}
      userRole={session.user.role_id}
      isDevFixture={session.isDevFixture}
    />
  );
}
