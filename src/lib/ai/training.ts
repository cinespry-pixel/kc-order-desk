import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AiPersonalityMode } from "@/lib/ai/types";
import type { SessionContext } from "@/lib/types";

export interface AiTrainingModule {
  id: string;
  title: string;
  category: "brand" | "operations" | "marketing" | "team" | "reporting" | "custom";
  content: string;
  enabled: boolean;
  is_builtin: boolean;
  updated_at: string;
}

export interface KcAiTrainingProfile {
  preferred_provider: "auto" | "groq_ai" | "google_gemini" | "openai_ai" | "builtin";
  default_personality: AiPersonalityMode;
  groq_fast_model: string;
  groq_tool_model: string;
  allow_gemini_fallback: boolean;
  allow_paid_fallback: boolean;
  daily_user_token_limit: number;
  feature_toggles: {
    insights_enabled: boolean;
    actions_enabled: boolean;
    memory_enabled: boolean;
    knowledge_rag_enabled: boolean;
  };
  brand_persona: string;
  response_language_mode: "auto_match" | "english" | "tamil" | "tanglish" | "hindi" | "hinglish";
  report_focus: "executive_full" | "fulfillment_bottlenecks" | "marketing_roi";
  modules: AiTrainingModule[];
  updated_at: string;
}

export function buildDefaultKcTrainingProfile(): KcAiTrainingProfile {
  const now = new Date().toISOString();
  return {
    preferred_provider: "auto",
    default_personality: "auto_adaptive",
    groq_fast_model: "llama-3.1-8b-instant",
    groq_tool_model: "llama-3.3-70b-versatile",
    allow_gemini_fallback: true,
    allow_paid_fallback: false,
    daily_user_token_limit: 120000,
    feature_toggles: {
      insights_enabled: true,
      actions_enabled: true,
      memory_enabled: true,
      knowledge_rag_enabled: true,
    },
    brand_persona:
      "You are KC Live AI, the intelligent digital assistant of KC Workspace by Siva Keerthivasan (K. Chinnadurai & Co.). You are knowledgeable, approachable, modern, practical, and naturally conversational.",
    response_language_mode: "auto_match",
    report_focus: "executive_full",
    updated_at: now,
    modules: [
      {
        id: "kc-brand-team",
        title: "KC Brand, Products & Team Hierarchy",
        category: "team",
        enabled: true,
        is_builtin: true,
        updated_at: now,
        content:
          "Company: K. Chinnadurai & Co., heritage South Indian textile, Kanchipuram silk saree, ethnic combo, and traditional brassware business. Leadership: Siva Keerthivasan (Managing Director — Read-Only executive oversight), Deepak (Team Lead — full operations & admin), Kanish (Ecommerce Manager). Collective Order Processing Team: Sasi, Nithiya, Kumutha (all orders shared across team without single-person auto-assignment). Creative Team: Sori Muthu (Video Editor), Sakthi (Cameraman).",
      },
      {
        id: "kc-order-shopify",
        title: "Order Desk & Shopify Operations Rules",
        category: "operations",
        enabled: true,
        is_builtin: true,
        updated_at: now,
        content:
          "Never equate internal completion with Shopify fulfillment; Shopify payment status, fulfillment status, and KC internal status (Unassigned -> Processing -> Packing -> Ready to Dispatch -> Completed, or On Hold with mandatory reason) are strictly separate. All dates & SLAs use Asia/Kolkata (IST). Order SLA colors: 5+ days unfulfilled = Red Critical, 1+ day unfulfilled = Orange Priority, 1-2 days recent = Green.",
      },
      {
        id: "kc-storefront-app",
        title: "Customer App (/shop) & Remote Builder (/app-studio)",
        category: "brand",
        enabled: true,
        is_builtin: true,
        updated_at: now,
        content:
          "Live customer storefront runs on /shop (plus Windows & Android live shells) powered dynamically by /app-studio published configuration and live catalog checkout + tracking.",
      },
      {
        id: "kc-marketing-os",
        title: "Marketing Tools OS & Channel Rules",
        category: "marketing",
        enabled: true,
        is_builtin: true,
        updated_at: now,
        content:
          "Meta WhatsApp Cloud API connects directly via Phone Number ID & Meta Access Token (no separate WABA connection needed). SMS follows India TRAI DLT + GSM-7/UCS-2 Tamil Unicode rules. AI Voice agents must disclose AI identity cleanly. Never bypass opt-in consent, Fatigue Shield caps, or Campaign Approval gates.",
      },
      {
        id: "kc-reporting-accuracy",
        title: "Report Formatting & Zero-Hallucination Policy",
        category: "reporting",
        enabled: true,
        is_builtin: true,
        updated_at: now,
        content:
          "Report all currency values cleanly in INR (₹). Always prioritize surfacing bottlenecks (overdue orders, payment pending value, stock holds, unanswered inbox threads, pending creative tasks). Never fabricate metrics missing from the live snapshot.",
      },
    ],
  };
}

export async function getAiTrainingProfile(
  session: SessionContext
): Promise<KcAiTrainingProfile> {
  const defaults = buildDefaultKcTrainingProfile();
  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const state = dev.readDevState();
    if (!state.aiTraining) return defaults;
    const saved = state.aiTraining as unknown as Partial<KcAiTrainingProfile>;
    return {
      ...defaults,
      ...saved,
      modules: Array.isArray(saved.modules) ? saved.modules : defaults.modules,
    };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return defaults;
  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "kc_ai_training_profile")
    .maybeSingle();

  if (!data?.value) return defaults;
  const val = data.value as Partial<KcAiTrainingProfile>;
  return {
    ...defaults,
    ...val,
    modules: Array.isArray(val.modules) && val.modules.length > 0 ? val.modules : defaults.modules,
  };
}

export async function saveAiTrainingProfile(
  session: SessionContext,
  next: KcAiTrainingProfile
): Promise<KcAiTrainingProfile> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify KC AI Training settings");
  }
  const clean: KcAiTrainingProfile = {
    ...next,
    modules: next.modules.map((m) => ({
      ...m,
      id: m.id || `rule-${crypto.randomUUID().slice(0, 8)}`,
      updated_at: m.updated_at || new Date().toISOString(),
    })),
    updated_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const state = dev.readDevState();
    state.aiTraining = clean as unknown as Record<string, unknown>;
    dev.writeDevState(state);
    return clean;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin not configured");
  const { error } = await admin.from("application_settings").upsert({
    key: "kc_ai_training_profile",
    value: clean,
    updated_by: session.user.id,
  });
  if (error) throw new Error(error.message);
  return clean;
}
