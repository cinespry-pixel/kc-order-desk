import { redirect } from "next/navigation";
import { AiStudioView } from "@/components/ai-studio-view";
import {
  KNOWLEDGE_COLLECTIONS,
  listKnowledgeDocuments,
} from "@/lib/ai/knowledge-store";
import { listAiActionAudits, listAiUsageLogs } from "@/lib/ai/memory-store";
import { getAiTrainingProfile } from "@/lib/ai/training";
import { getCurrentSession } from "@/lib/data-repository";
import { listMarketingProviders } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function AiStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [profile, providers, documents, usageLogs, actionAudits] = await Promise.all([
    getAiTrainingProfile(session),
    listMarketingProviders(session),
    listKnowledgeDocuments(session),
    listAiUsageLogs(session),
    listAiActionAudits(session),
  ]);

  const aiProviders = providers.filter((p) => p.category === "ai");

  return (
    <AiStudioView
      initialProfile={profile}
      initialAiProviders={aiProviders}
      initialDocs={documents}
      collections={KNOWLEDGE_COLLECTIONS}
      initialUsageLogs={usageLogs}
      initialActionAudits={actionAudits}
      userRole={session.user.role_id}
    />
  );
}
