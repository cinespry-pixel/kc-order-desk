import { redirect } from "next/navigation";
import { ContentStudioView } from "@/components/content-studio-view";
import {
  getCurrentSession,
  listContentStudio,
  listTeamProfiles,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ContentStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [{ ideas, comments }, { profiles }] = await Promise.all([
    listContentStudio(session),
    listTeamProfiles(session),
  ]);

  return (
    <ContentStudioView
      profiles={profiles}
      initialIdeas={ideas}
      initialComments={comments}
    />
  );
}
