import { redirect } from "next/navigation";
import { AiStudioView } from "@/components/ai-studio-view";
import {
  KNOWLEDGE_COLLECTIONS,
  listKnowledgeDocuments,
} from "@/lib/ai/knowledge-store";
import {
  listAiActionAudits,
  listAiUsageLogs,
  listUserConversations,
  listUserMemories,
} from "@/lib/ai/memory-store";
import {
  listAiDiagnosticLogs,
  listAiProviderViews,
} from "@/lib/ai/provider-manager";
import { listRegisteredModulesForRole } from "@/lib/ai/registry";
import { listWorkspaceToolsMetadata } from "@/lib/ai/tools";
import { getAiTrainingProfile } from "@/lib/ai/training";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AiStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [
    profile,
    providers,
    documents,
    usageLogs,
    diagnosticLogs,
    actionAudits,
    memories,
    conversations,
  ] = await Promise.all([
    getAiTrainingProfile(session),
    listAiProviderViews(session),
    listKnowledgeDocuments(session),
    listAiUsageLogs(session),
    listAiDiagnosticLogs(session),
    listAiActionAudits(session),
    listUserMemories(session),
    listUserConversations(session),
  ]);

  const workspaceModules = listRegisteredModulesForRole(session.user.role_id);
  const workspaceTools = listWorkspaceToolsMetadata(session.user.role_id);

  return (
    <AiStudioView
      initialProfile={profile}
      initialProviders={providers}
      initialDocs={documents}
      collections={KNOWLEDGE_COLLECTIONS}
      initialUsageLogs={usageLogs}
      initialDiagnosticLogs={diagnosticLogs}
      initialActionAudits={actionAudits}
      initialMemories={memories}
      initialConversations={conversations}
      workspaceModules={workspaceModules}
      workspaceTools={workspaceTools}
      userRole={session.user.role_id}
    />
  );
}
