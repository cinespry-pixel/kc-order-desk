import { redirect } from "next/navigation";
import { AiWorkspaceView } from "@/components/ai/ai-workspace-view";
import { generateWorkspaceInsights } from "@/lib/ai/insights";
import {
  getUserAiPreferences,
  listUserConversations,
  listUserMemories,
} from "@/lib/ai/memory-store";
import { resolveAiExecutionContext } from "@/lib/ai/provider-manager";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AiWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const resolvedParams = await searchParams;
  const [conversations, insights, memories, prefs, resolvedCtx] = await Promise.all([
    listUserConversations(session),
    generateWorkspaceInsights(session),
    listUserMemories(session),
    getUserAiPreferences(session),
    resolveAiExecutionContext(session),
  ]);

  return (
    <AiWorkspaceView
      initialConversations={conversations}
      initialInsights={insights}
      initialMemories={memories}
      initialPrefs={prefs}
      initialFromPath={resolvedParams.from}
      activeEngineLabel={
        resolvedCtx.gemini.apiKey
          ? `Google Gemini · ${resolvedCtx.gemini.defaultModel || "Model unconfigured"} (${resolvedCtx.gemini.status.replace(/_/g, " ")})`
          : "Google Gemini (Not Configured)"
      }
      userRole={session.user.role_id}
      userName={session.user.full_name}
    />
  );
}
