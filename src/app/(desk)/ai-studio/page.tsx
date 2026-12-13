import { redirect } from "next/navigation";
import { AiStudioView } from "@/components/ai-studio-view";
import { getAiTrainingProfile } from "@/lib/ai/training";
import { getCurrentSession } from "@/lib/data-repository";
import { listMarketingProviders } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function AiStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [profile, providers] = await Promise.all([
    getAiTrainingProfile(session),
    listMarketingProviders(session),
  ]);
  const aiProviders = providers.filter((p) => p.category === "ai");

  return (
    <AiStudioView
      initialProfile={profile}
      initialAiProviders={aiProviders}
      userRole={session.user.role_id}
    />
  );
}
