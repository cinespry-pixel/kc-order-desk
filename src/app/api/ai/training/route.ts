import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  buildDefaultKcTrainingProfile,
  getAiTrainingProfile,
  saveAiTrainingProfile,
} from "@/lib/ai/training";
import {
  listMarketingProviders,
  saveOrTestMarketingProvider,
} from "@/lib/marketing/store";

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
  action: z.enum(["save_training", "reset_defaults", "save_ai_key", "disconnect_ai_key"]),
  preferred_provider: z
    .enum(["auto", "google_gemini", "groq_ai", "openai_ai", "builtin"])
    .optional(),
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
  groq_fast_model: z.string().trim().max(120).optional(),
  groq_tool_model: z.string().trim().max(120).optional(),
  allow_gemini_fallback: z.boolean().optional(),
  allow_paid_fallback: z.boolean().optional(),
  daily_user_token_limit: z.number().int().min(1000).max(5_000_000).optional(),
  feature_toggles: z
    .object({
      insights_enabled: z.boolean(),
      actions_enabled: z.boolean(),
      memory_enabled: z.boolean(),
      knowledge_rag_enabled: z.boolean(),
    })
    .optional(),
  brand_persona: z.string().trim().min(5).max(2000).optional(),
  response_language_mode: z
    .enum(["auto_match", "english", "tamil", "tanglish", "hindi", "hinglish"])
    .optional(),
  report_focus: z
    .enum(["executive_full", "fulfillment_bottlenecks", "marketing_roi"])
    .optional(),
  modules: z.array(moduleSchema).max(40).optional(),
  provider_key: z.enum(["google_gemini", "groq_ai", "openai_ai"]).optional(),
  api_key: z.string().trim().optional(),
  model: z.string().trim().optional(),
  verify_live: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const [profile, providers] = await Promise.all([
      getAiTrainingProfile(auth.session),
      listMarketingProviders(auth.session),
    ]);
    const aiProviders = providers.filter((p) => p.category === "ai");
    return NextResponse.json({ profile, aiProviders });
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
      return NextResponse.json({ profile: saved, message: "Reset to KC pre-trained knowledge." });
    }

    if (data.action === "disconnect_ai_key") {
      if (!data.provider_key) {
        return jsonError("Select an AI provider to disconnect.", 400);
      }
      const saveRes = await saveOrTestMarketingProvider(auth.session, {
        provider_key: data.provider_key,
        action: "disconnect",
        config: {},
        secrets: {},
      });
      let updatedProfile = await getAiTrainingProfile(auth.session);
      if (updatedProfile.preferred_provider === data.provider_key) {
        updatedProfile = await saveAiTrainingProfile(auth.session, {
          ...updatedProfile,
          preferred_provider: "auto",
        });
      }
      return NextResponse.json({
        ok: true,
        message: saveRes.message,
        profile: updatedProfile,
        aiProviders: saveRes.providers.filter((p) => p.category === "ai"),
      });
    }

    if (data.action === "save_ai_key") {
      if (!data.provider_key || !data.api_key) {
        return jsonError("Select an AI provider and paste your API key.", 400);
      }
      const configPayload: Record<string, string | boolean | number> = {
        connection_mode: "api",
      };
      if (data.model) configPayload.model = data.model;

      const saveRes = await saveOrTestMarketingProvider(auth.session, {
        provider_key: data.provider_key,
        action: data.verify_live ? "test" : "save",
        config: configPayload,
        secrets: { api_key: data.api_key },
      });

      let updatedProfile = await getAiTrainingProfile(auth.session);
      if (
        (saveRes.ok || !data.verify_live) &&
        (data.provider_key === "google_gemini" || data.provider_key === "groq_ai")
      ) {
        updatedProfile = await saveAiTrainingProfile(auth.session, {
          ...updatedProfile,
          preferred_provider: data.provider_key,
          allow_gemini_fallback:
            data.provider_key === "google_gemini" ? true : updatedProfile.allow_gemini_fallback,
        });
      }

      return NextResponse.json({
        ok: saveRes.ok,
        message: saveRes.message,
        profile: updatedProfile,
        aiProviders: saveRes.providers.filter((p) => p.category === "ai"),
      });
    }

    const existing = await getAiTrainingProfile(auth.session);
    const saved = await saveAiTrainingProfile(auth.session, {
      preferred_provider: data.preferred_provider ?? existing.preferred_provider,
      default_personality: data.default_personality ?? existing.default_personality,
      groq_fast_model: data.groq_fast_model ?? existing.groq_fast_model,
      groq_tool_model: data.groq_tool_model ?? existing.groq_tool_model,
      allow_gemini_fallback: data.allow_gemini_fallback ?? existing.allow_gemini_fallback,
      allow_paid_fallback: data.allow_paid_fallback ?? existing.allow_paid_fallback,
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
      message: "KC AI Training & Knowledge Base updated.",
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save AI Studio", 400);
  }
}
