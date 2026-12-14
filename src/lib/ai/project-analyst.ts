import { runAdvancedAiChat } from "@/lib/ai/gemini-engine";
import type { SessionContext } from "@/lib/types";

export async function askLiveProjectAnalyst(
  session: SessionContext,
  params: {
    prompt: string;
    currentPath?: string;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
  }
): Promise<{
  reply: string;
  engine: string;
  isFreeEngine: boolean;
  snapshotSummary: string;
}> {
  const res = await runAdvancedAiChat(session, {
    prompt: params.prompt,
    currentPath: params.currentPath,
    isTemporary: true,
  });
  return {
    reply: res.reply,
    engine: res.engine,
    isFreeEngine: res.provider !== "openai_ai",
    snapshotSummary: `${res.tool_calls.length} tools executed in ${res.latency_ms}ms`,
  };
}
