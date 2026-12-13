import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  fetchAvailableGeminiModels,
  fetchAvailableGroqModels,
} from "@/lib/ai/groq-engine";
import { listAiUsageLogs } from "@/lib/ai/memory-store";
import { getStoredAiProviderSecrets } from "@/lib/marketing/store";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const [keys, usageLogs] = await Promise.all([
      getStoredAiProviderSecrets(auth.session),
      listAiUsageLogs(auth.session),
    ]);

    const [groqCheck, geminiCheck] = await Promise.all([
      keys.groqKey
        ? fetchAvailableGroqModels(keys.groqKey)
        : Promise.resolve({ ok: false, models: [], error: "Groq API key not set." }),
      keys.geminiKey
        ? fetchAvailableGeminiModels(keys.geminiKey)
        : Promise.resolve({ ok: false, models: [], error: "Gemini API key not set." }),
    ]);

    const totalRequests = usageLogs.length;
    const totalTokensIn = usageLogs.reduce((s, u) => s + (u.tokens_in || 0), 0);
    const totalTokensOut = usageLogs.reduce((s, u) => s + (u.tokens_out || 0), 0);
    const avgLatencyMs =
      totalRequests > 0
        ? Math.round(usageLogs.reduce((s, u) => s + (u.latency_ms || 0), 0) / totalRequests)
        : 0;
    const avgToolMs =
      totalRequests > 0
        ? Math.round(usageLogs.reduce((s, u) => s + (u.tool_duration_ms || 0), 0) / totalRequests)
        : 0;
    const rateLimitErrors = usageLogs.filter((u) => u.status === "rate_limited").length;

    return NextResponse.json({
      groq: {
        configured: Boolean(keys.groqKey),
        connected: groqCheck.ok,
        error: groqCheck.error,
        models: groqCheck.models,
      },
      gemini: {
        configured: Boolean(keys.geminiKey),
        connected: geminiCheck.ok,
        error: geminiCheck.error,
        models: geminiCheck.models,
        selected_model: keys.geminiModel,
      },
      fallback_configured: {
        gemini: Boolean(keys.geminiKey),
        openai: Boolean(keys.openaiKey),
      },
      usage_summary: {
        total_requests: totalRequests,
        tokens_in: totalTokensIn,
        tokens_out: totalTokensOut,
        avg_latency_ms: avgLatencyMs,
        avg_tool_duration_ms: avgToolMs,
        rate_limit_errors: rateLimitErrors,
      },
      usage_logs: usageLogs.slice(0, 30),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load AI telemetry", 500);
  }
}
