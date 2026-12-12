import { redirect } from "next/navigation";
import { ContentStudioView } from "@/components/content-studio-view";
import {
  getCurrentSession,
  getInstagramStats,
  listContentStudio,
  listTeamProfiles,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ContentStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [{ ideas, comments }, { profiles }, instagramStats] = await Promise.all([
    listContentStudio(session),
    listTeamProfiles(session),
    getInstagramStats(session),
  ]);

  return (
    <ContentStudioView
      profiles={profiles}
      initialIdeas={ideas}
      initialComments={comments}
      initialInstagramStats={instagramStats}
      canEditInstagram={["team_lead", "ecommerce_manager", "creative_staff"].includes(
        session.user.role_id
      )}
    />
  );
}
