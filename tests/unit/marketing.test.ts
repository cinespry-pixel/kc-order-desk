import { describe, expect, it } from "vitest";
import { buildDefaultKcTrainingProfile } from "@/lib/ai/training";
import {
  MARKETING_PROVIDER_CATALOG,
  analyzeSmsText,
  redactSensitiveFields,
  testMarketingProviderConnection,
} from "@/lib/marketing/providers";
import { executeFlowRun } from "@/lib/marketing/flow-engine";
import { runMarketingCopilotPrompt } from "@/lib/marketing/copilot";
import type {
  MarketingContact,
  MarketingFlow,
  MarketingGlobalControls,
} from "@/lib/marketing/types";

const defaultControls: MarketingGlobalControls = {
  emergency_stop: false,
  sandbox_mode: true,
  require_campaign_approval: true,
  daily_spend_limit_inr: 15000,
  default_frequency_cap_hours: 24,
  quiet_hours_start: "21:00",
  quiet_hours_end: "09:00",
  attribution_window_days: 7,
  branches: ["Main Flagship"],
};

describe("Marketing OS Core Logic", () => {
  it("computes GSM-7 vs UCS-2 Tamil Unicode SMS segments accurately", () => {
    const english = analyzeSmsText("Thank you for shopping at K. Chinnadurai & Co.");
    expect(english.encoding).toBe("GSM-7");
    expect(english.segments).toBe(1);

    const tamilLong = analyzeSmsText("வணக்கம்! ".repeat(12));
    expect(tamilLong.encoding).toBe("UCS-2 (Tamil/Unicode)");
    expect(tamilLong.segments).toBeGreaterThan(1);
    expect(tamilLong.estimatedCostPerSmsInr).toBeGreaterThan(0.25);
  });

  it("redacts sensitive token, secret, authorization, and signature fields", () => {
    const clean = redactSensitiveFields({
      access_token: "EAAG12345secret",
      nested: {
        api_key: "sk-live-999",
        campaign_name: "Pongal Silk",
      },
      authorization: "Bearer xyz",
    }) as Record<string, unknown>;

    expect(String(clean.access_token)).not.toContain("12345secret");
    expect(String(clean.access_token)).toContain("••••");
    expect(String(clean.authorization)).not.toContain("Bearer xyz");
    expect(String((clean.nested as Record<string, unknown>).api_key)).not.toContain("sk-live-999");
    expect((clean.nested as Record<string, unknown>).campaign_name).toBe("Pongal Silk");
  });

  it("evaluates topological visual automation flows and enforces consent / emergency stop", () => {
    const flow: MarketingFlow = {
      id: "flow-test",
      name: "Abandoned Recovery",
      description: null,
      kind: "journey",
      status: "published",
      version: 1,
      trigger_type: "abandoned_checkout",
      nodes: [
        { id: "n1", category: "trigger", type: "abandoned_checkout", label: "Trigger", x: 0, y: 0, config: {} },
        { id: "n2", category: "logic", type: "consent_check", label: "Consent", x: 100, y: 0, config: { channel: "whatsapp" } },
        { id: "n3", category: "action", type: "send_whatsapp", label: "Send WA", x: 200, y: 0, config: {} },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
      quiet_hours_enabled: true,
      frequency_cap_hours: 24,
      goal_type: null,
      execution_count: 0,
      conversion_count: 0,
      published_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const contact: MarketingContact = {
      id: "c-1",
      shopify_customer_id: null,
      full_name: "Meenakshi Sundaram",
      email: "m@example.com",
      phone_e164: "+919840011223",
      instagram_handle: null,
      branch: "Main Flagship",
      preferred_language: "ta",
      preferred_channel: "whatsapp",
      tags: ["repeat"],
      custom_fields: {},
      lifecycle_stage: "repeat",
      lead_score: 75,
      total_orders: 3,
      total_spent: 28000,
      last_order_at: null,
      whatsapp_opt_in: true,
      email_opt_in: true,
      sms_opt_in: false,
      voice_opt_in: false,
      suppressed: false,
      consent_history: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const controls = defaultControls;

    const dryRun = executeFlowRun({ flow, contact, controls, isDryRun: true });
    expect(dryRun.status).toBe("completed");
    expect(dryRun.step_trace.length).toBe(3);

    const stoppedRun = executeFlowRun({
      flow,
      contact,
      controls: { ...controls, emergency_stop: true },
      isDryRun: false,
    });
    expect(stoppedRun.status).toBe("exited");
  });

  it("answers Marketing Copilot prompts grounded in real metrics and drafts festival campaigns", () => {
    const res = runMarketingCopilotPrompt({
      prompt: "Draft a Tamil Pongal WhatsApp campaign for repeat silk customers",
      contacts: [],
      campaigns: [],
      conversations: [],
      overview: {
        total_conversations: 0,
        pending_customer_replies: 0,
        ai_handled_conversations: 0,
        human_handled_conversations: 0,
        active_campaigns: 0,
        messages_sent: 0,
        messages_delivered: 0,
        messages_read: 0,
        messages_failed: 0,
        total_leads_generated: 0,
        total_contacts: 0,
        campaign_attributed_revenue_inr: 0,
        abandoned_recovery_revenue_inr: 0,
        scheduled_social_posts: 0,
        upcoming_campaigns: 0,
        voice_calls_total: 0,
        voice_calls_completed: 0,
        marketing_expenses_inr: 0,
        estimated_cost_per_conversion_inr: 0,
        channel_breakdown: [],
        connected_providers: 0,
        total_providers: 19,
        controls: defaultControls,
        activity_feed: [],
      },
    });

    expect(res.usedTools.length).toBeGreaterThan(0);
    expect(res.suggestedDraft?.channel).toBe("whatsapp");
    expect(res.suggestedDraft?.title).toContain("Pongal");
  });

  it("validates manual configuration mode across any marketing integration without network secrets", async () => {
    const okManual = await testMarketingProviderConnection(
      "whatsapp_cloud",
      {
        connection_mode: "manual",
        manual_account_label: "+919840010000 KC Showroom",
      },
      {}
    );
    expect(okManual.ok).toBe(true);
    expect(okManual.status).toBe("configured");

    const badManual = await testMarketingProviderConnection(
      "instagram_graph",
      { connection_mode: "manual", manual_account_label: "" },
      {}
    );
    expect(badManual.ok).toBe(false);
    expect(badManual.status).toBe("error");
  });

  it("includes free-tier Google Gemini and Groq Cloud AI adapters in provider catalog", () => {
    const gemini = MARKETING_PROVIDER_CATALOG.find((p) => p.provider_key === "google_gemini");
    const groq = MARKETING_PROVIDER_CATALOG.find((p) => p.provider_key === "groq_ai");
    expect(gemini?.display_name).toContain("Free");
    expect(groq?.display_name).toContain("Free");
  });

  it("provides pre-trained KC Workspace operational, brand, team, and marketing knowledge modules", () => {
    const profile = buildDefaultKcTrainingProfile();
    expect(profile.modules.length).toBeGreaterThanOrEqual(5);
    expect(profile.modules.every((m) => m.enabled && m.is_builtin)).toBe(true);
    const fullText = profile.modules.map((m) => m.content).join(" ");
    expect(fullText).toContain("Siva Keerthivasan");
    expect(fullText).toContain("Sasi");
    expect(fullText).toContain("Shopify");
  });
});
