import { redirect } from "next/navigation";
import { SocialStudioView } from "@/components/marketing/social-studio-view";
import { getCurrentSession, listTeamProfiles } from "@/lib/data-repository";
import { getMarketingGlobalControls, listSocialPosts } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingSocialPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [posts, team, controls] = await Promise.all([
    listSocialPosts(session),
    listTeamProfiles(session),
    getMarketingGlobalControls(session),
  ]);

  return (
    <SocialStudioView
      initialPosts={posts}
      teamMembers={team.profiles}
      branches={controls.branches}
      userRole={session.user.role_id}
    />
  );
}
