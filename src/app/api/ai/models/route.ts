import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listAiUsageLogs } from "@/lib/ai/memory-store";
import {
  discoverGeminiModelsWithSdk,
  listAiDiagnosticLogs,
  listAiProviderViews,
  resolveAiExecutionContext,
} from "@/lib/ai/provider-manager";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const liveRefresh = searchParams.get("refresh") === "true";

  try {
    const [providers, ctx, usageLogs, diagnosticLogs] = await Promise.all([
      listAiProviderViews(auth.session),
      resolveAiExecutionContext(auth.session),
      listAiUsageLogs(auth.session),
      listAiDiagnosticLogs(auth.session),
    ]);

    const gemView = providers.find((p) => p.provider_key === "google_gemini");
    let geminiModels = gemView?.discovered_models || [];
    let geminiError = gemView?.last_error || undefined;

    if (liveRefresh && ctx.gemini.apiKey) {
      const disc = await discoverGeminiModelsWithSdk(
        ctx.gemini.apiKey,
        ctx.gemini.unavailableModels,
        ctx.gemini.verifiedModels
      );
      if (disc.ok) {
        geminiModels = disc.models;
        geminiError = undefined;
      } else {
        geminiError = disc.error;
      }
    }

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
      primary_provider: ctx.primaryProvider,
      providers,
      gemini: {
        configured: Boolean(ctx.gemini.apiKey),
        status: ctx.gemini.status,
        connected: ctx.gemini.status === "connected_tested",
        error: geminiError,
        models: geminiModels,
        selected_model: ctx.gemini.defaultModel,
        fast_model: ctx.gemini.fastModel,
        analysis_model: ctx.gemini.analysisModel,
        multimodal_model: ctx.gemini.multimodalModel,
        embedding_model: ctx.gemini.embeddingModel,
      },
      groq: {
        configured: Boolean(ctx.groq.apiKey),
        backup_enabled: ctx.groq.backupEnabled,
        models: providers.find((p) => p.provider_key === "groq_ai")?.discovered_models || [],
      },
      usage_summary: {
        total_requests: totalRequests,
        tokens_in: totalTokensIn,
        tokens_out: totalTokensOut,
        avg_latency_ms: avgLatencyMs,
        avg_tool_duration_ms: avgToolMs,
        rate_limit_errors: rateLimitErrors,
      },
      usage_logs: usageLogs.slice(0, 40),
      diagnostic_logs: diagnosticLogs.slice(0, 50),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load AI telemetry", 500);
  }
}
