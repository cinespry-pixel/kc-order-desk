import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  disconnectAiProvider,
  listAiProviderViews,
  repairAndVerifyGeminiModels,
  saveAndVerifyAiProvider,
} from "@/lib/ai/provider-manager";
import {
  buildDefaultKcTrainingProfile,
  getAiTrainingProfile,
  saveAiTrainingProfile,
} from "@/lib/ai/training";

const moduleSchema = z.object({
  id: z.string(),
  title: z.string().trim().min(2).max(120),
  category: z.enum(["brand", "operations", "marketing", "team", "reporting", "custom"]),
  content: z.string().trim().min(4).max(4000),
  enabled: z.boolean(),
  is_builtin: z.boolean().default(false),
  updated_at: z.string().optional(),
});

const trainingSaveSchema = z.object({
  action: z.enum([
    "save_training",
    "reset_defaults",
    "save_ai_key",
    "test_capabilities",
    "repair_models",
    "disconnect_ai_key",
  ]),
  preferred_provider: z.enum(["google_gemini", "groq_ai", "openai_ai"]).optional(),
  default_personality: z
    .enum([
      "auto_adaptive",
      "friendly_companion",
      "professional_executive",
      "business_analyst",
      "marketing_strategist",
      "technical_expert",
      "creative_partner",
    ])
    .optional(),
  allow_groq_backup: z.boolean().optional(),
  allow_paid_fallback: z.boolean().optional(),
  allow_external_pii_sharing: z.boolean().optional(),
  allow_external_analytics_sharing: z.boolean().optional(),
  web_grounding_enabled: z.boolean().optional(),
  daily_user_token_limit: z.number().int().min(1000).max(5_000_000).optional(),
  feature_toggles: z
    .object({
      insights_enabled: z.boolean(),
      actions_enabled: z.boolean(),
      memory_enabled: z.boolean(),
      knowledge_rag_enabled: z.boolean(),
    })
    .optional(),
  brand_persona: z.string().trim().min(5).max(3000).optional(),
  response_language_mode: z
    .enum(["auto_match", "english", "tamil", "tanglish", "hindi", "hinglish"])
    .optional(),
  report_focus: z
    .enum(["executive_full", "fulfillment_bottlenecks", "marketing_roi"])
    .optional(),
  modules: z.array(moduleSchema).max(40).optional(),
  provider_key: z.enum(["google_gemini", "groq_ai", "openai_ai"]).optional(),
  api_key: z.string().trim().optional(),
  default_model: z.string().trim().optional(),
  fast_model: z.string().trim().optional(),
  analysis_model: z.string().trim().optional(),
  multimodal_model: z.string().trim().optional(),
  embedding_model: z.string().trim().optional(),
  preferred_model: z.string().trim().optional(),
  apply_all_roles: z.boolean().optional(),
  is_backup_enabled: z.boolean().optional(),
  verify_live: z.boolean().optional(),
  test_streaming: z.boolean().optional(),
  test_function_calling: z.boolean().optional(),
  test_multimodal: z.boolean().optional(),
  test_embeddings: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const [profile, providers] = await Promise.all([
      getAiTrainingProfile(auth.session),
      listAiProviderViews(auth.session),
    ]);
    return NextResponse.json({ profile, providers });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load AI Studio", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = trainingSaveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid AI Studio payload", 400);
  }

  try {
    const data = parsed.data;
    if (data.action === "reset_defaults") {
      const defaults = buildDefaultKcTrainingProfile();
      const saved = await saveAiTrainingProfile(auth.session, defaults);
      return NextResponse.json({
        profile: saved,
        message: "Reset personality & pre-trained KC rules to defaults.",
      });
    }

    if (data.action === "disconnect_ai_key") {
      if (!data.provider_key) {
        return jsonError("Select an AI provider to disconnect.", 400);
      }
      const res = await disconnectAiProvider(auth.session, data.provider_key);
      let updatedProfile = await getAiTrainingProfile(auth.session);
      if (updatedProfile.preferred_provider === data.provider_key) {
        updatedProfile = await saveAiTrainingProfile(auth.session, {
          ...updatedProfile,
          preferred_provider: "google_gemini",
        });
      }
      return NextResponse.json({
        ok: true,
        message: res.message,
        profile: updatedProfile,
        providers: res.providers,
      });
    }

    if (data.action === "repair_models") {
      const res = await repairAndVerifyGeminiModels(auth.session, {
        preferredModel: data.preferred_model,
        applyAllRoles: data.apply_all_roles ?? true,
      });
      const profile = await getAiTrainingProfile(auth.session);
      return NextResponse.json({
        ok: res.ok,
        message: res.message,
        provider: res.provider,
        providers: res.providers,
        repairedModels: res.repairedModels,
        profile,
      });
    }

    if (data.action === "save_ai_key" || data.action === "test_capabilities") {
      const pk = data.provider_key || "google_gemini";
      const res = await saveAndVerifyAiProvider(auth.session, {
        provider_key: pk,
        api_key: data.api_key,
        default_model: data.default_model,
        fast_model: data.fast_model,
        analysis_model: data.analysis_model,
        multimodal_model: data.multimodal_model,
        embedding_model: data.embedding_model,
        is_backup_enabled: data.is_backup_enabled,
        verify_live: data.action === "test_capabilities" ? true : Boolean(data.verify_live),
        test_streaming: data.test_streaming,
        test_function_calling: data.test_function_calling,
        test_multimodal: data.test_multimodal,
        test_embeddings: data.test_embeddings,
      });

      const profile = await getAiTrainingProfile(auth.session);
      return NextResponse.json({
        ok: res.ok,
        message: res.message,
        provider: res.provider,
        providers: res.providers,
        suggestedReplacement: res.suggestedReplacement,
        streamingOk: res.streamingOk,
        functionCallingOk: res.functionCallingOk,
        multimodalOk: res.multimodalOk,
        embeddingsOk: res.embeddingsOk,
        profile,
      });
    }

    const existing = await getAiTrainingProfile(auth.session);
    const saved = await saveAiTrainingProfile(auth.session, {
      preferred_provider: data.preferred_provider ?? existing.preferred_provider,
      default_personality: data.default_personality ?? existing.default_personality,
      allow_groq_backup: data.allow_groq_backup ?? existing.allow_groq_backup,
      allow_paid_fallback: data.allow_paid_fallback ?? existing.allow_paid_fallback,
      allow_external_pii_sharing:
        data.allow_external_pii_sharing ?? existing.allow_external_pii_sharing,
      allow_external_analytics_sharing:
        data.allow_external_analytics_sharing ?? existing.allow_external_analytics_sharing,
      web_grounding_enabled: data.web_grounding_enabled ?? existing.web_grounding_enabled,
      daily_user_token_limit: data.daily_user_token_limit ?? existing.daily_user_token_limit,
      feature_toggles: data.feature_toggles ?? existing.feature_toggles,
      brand_persona: data.brand_persona ?? existing.brand_persona,
      response_language_mode:
        data.response_language_mode ?? existing.response_language_mode,
      report_focus: data.report_focus ?? existing.report_focus,
      modules: data.modules
        ? data.modules.map((m) => ({
            ...m,
            updated_at: m.updated_at || new Date().toISOString(),
          }))
        : existing.modules,
      updated_at: new Date().toISOString(),
    });
    return NextResponse.json({
      profile: saved,
      message: "KC AI Engine settings & privacy governance saved.",
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save AI Studio", 400);
  }
}
