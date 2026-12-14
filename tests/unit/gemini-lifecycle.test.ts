import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

const generateContentMock = vi.fn();
const generateContentStreamMock = vi.fn();
const embedContentMock = vi.fn();
const listModelsMock = vi.fn();

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      list: listModelsMock,
      generateContent: generateContentMock,
      generateContentStream: generateContentStreamMock,
      embedContent: embedContentMock,
    },
  })),
}));

import { runAdvancedAiChat } from "@/lib/ai/gemini-engine";
import { routeUserIntent } from "@/lib/ai/intent-router";
import { upsertKnowledgeDocument } from "@/lib/ai/knowledge-store";
import {
  markGeminiModelUnavailable,
  repairAndVerifyGeminiModels,
  resolveAiExecutionContext,
  saveAndVerifyAiProvider,
} from "@/lib/ai/provider-manager";
import { saveAiTrainingProfile, buildDefaultKcTrainingProfile } from "@/lib/ai/training";
import type { SessionContext } from "@/lib/types";

const DEV_STATE_FILE = path.join(os.tmpdir(), "kc-order-desk-dev-state-v4.json");

const leadSession: SessionContext = {
  user: {
    id: "lead-1",
    email: "lead@kchinnadurai.in",
    full_name: "Deepak",
    job_title: "Team Lead",
    role_id: "team_lead",
    phone_e164: null,
    avatar_initials: "DK",
    theme_preference: "system",
    is_active: true,
    last_seen_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  staffProfile: null,
  isDevFixture: true,
};

const creativeSession: SessionContext = {
  user: {
    id: "creative-1",
    email: "sakthi@kchinnadurai.in",
    full_name: "Sakthi",
    job_title: "Cameraman",
    role_id: "creative_staff",
    phone_e164: null,
    avatar_initials: "SK",
    theme_preference: "system",
    is_active: true,
    last_seen_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  staffProfile: null,
  isDevFixture: true,
};

function makeStream(chunks: string[]) {
  return (async function* () {
    for (const text of chunks) {
      yield {
        text,
        usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 15, thoughtsTokenCount: 0 },
      };
    }
  })();
}

describe("KC Live AI 2.0 — Dynamic Discovery, Validation, Smart Repair & All 17 Scenarios", () => {
  beforeEach(async () => {
    try {
      fs.unlinkSync(DEV_STATE_FILE);
    } catch {
      // clean slate
    }
    vi.clearAllMocks();
    generateContentMock.mockReset();
    generateContentStreamMock.mockReset();
    embedContentMock.mockReset();
    listModelsMock.mockReset();

    listModelsMock.mockImplementation(async () => {
      const items = [
        {
          name: "models/gemini-2.5-flash",
          displayName: "Gemini 2.5 Flash (Deprecated)",
          supportedActions: ["generateContent"],
        },
        {
          name: "models/gemini-3.5-flash-lite",
          displayName: "Gemini 3.5 Flash-Lite",
          supportedActions: ["generateContent"],
        },
        {
          name: "models/gemini-3.5-flash",
          displayName: "Gemini 3.5 Flash",
          supportedActions: ["generateContent"],
        },
        {
          name: "models/gemini-embedding-001",
          displayName: "Gemini Embedding 001",
          supportedActions: ["embedContent"],
        },
      ];
      return {
        async *[Symbol.asyncIterator]() {
          for (const it of items) yield it;
        },
      };
    });

    generateContentMock.mockImplementation(async (req: { model: string; contents: unknown }) => {
      if (req.model === "gemini-2.5-flash") {
        throw new Error("404 models/gemini-2.5-flash is not found for API version v1beta");
      }
      return {
        text: "OK",
        functionCalls: [],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4 },
      };
    });

    generateContentStreamMock.mockImplementation(async (req: { model: string }) => {
      if (req.model === "gemini-2.5-flash") {
        throw new Error("404 models/gemini-2.5-flash is not found");
      }
      return makeStream(["OK"]);
    });

    embedContentMock.mockImplementation(async () => ({
      embeddings: [{ values: new Array(384).fill(0.05) }],
    }));

    await saveAiTrainingProfile(leadSession, buildDefaultKcTrainingProfile());
  });

  afterEach(() => {
    try {
      fs.unlinkSync(DEV_STATE_FILE);
    } catch {
      // clean slate
    }
  });

  it("reproduces HTTP 404 MODEL_UNAVAILABLE on broken model, blocks repeats, repairs via Smart Model Repair, & updates ALL slots", async () => {
    // Admin saves key pointing at unavailable gemini-2.5-flash
    const badVerify = await saveAndVerifyAiProvider(leadSession, {
      provider_key: "google_gemini",
      api_key: "AIzaSyLiveRepairTestKey1234567890",
      default_model: "gemini-2.5-flash",
      fast_model: "gemini-2.5-flash",
      analysis_model: "gemini-2.5-flash",
      multimodal_model: "gemini-2.5-flash",
      verify_live: true,
    });

    expect(badVerify.ok).toBe(false);
    expect(badVerify.provider.status).toBe("model_unavailable");
    expect(badVerify.suggestedReplacement).toBe("gemini-3.5-flash-lite");
    expect(badVerify.provider.unavailable_models).toContain("gemini-2.5-flash");

    // Repeated runtime chat call to dead model must be blocked immediately without calling SDK
    const callsBefore = generateContentStreamMock.mock.calls.length;
    const blockedRes = await runAdvancedAiChat(leadSession, { prompt: "Hi, how are you?" });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.error_code).toBe("MODEL_UNAVAILABLE");
    expect(generateContentStreamMock.mock.calls.length).toBe(callsBefore);

    // One-click Smart Model Repair ("Use Recommended Model") discovers, tests live, & updates ALL role slots
    const repaired = await repairAndVerifyGeminiModels(leadSession, {
      preferredModel: badVerify.suggestedReplacement,
      applyAllRoles: true,
    });
    expect(repaired.ok).toBe(true);
    expect(repaired.provider.status).toBe("connected_tested");
    expect(repaired.repairedModels.default_model).toBe("gemini-3.5-flash-lite");
    expect(repaired.repairedModels.fast_model).toBe("gemini-3.5-flash-lite");
    expect(repaired.repairedModels.analysis_model).toBe("gemini-3.5-flash");
    expect(repaired.repairedModels.multimodal_model).toBe("gemini-3.5-flash");
    expect(repaired.repairedModels.embedding_model).toBe("gemini-embedding-001");
    expect(repaired.provider.discovered_models.find((m) => m.id === "gemini-2.5-flash")?.verification_status).toBe(
      "unavailable"
    );
    expect(
      repaired.provider.discovered_models.find((m) => m.id === "gemini-3.5-flash-lite")?.verification_status
    ).toBe("verified");

    // Cache invalidation & DB persistence verified immediately across fresh resolution
    const freshCtx = await resolveAiExecutionContext(leadSession);
    expect(freshCtx.gemini.defaultModel).toBe("gemini-3.5-flash-lite");
    expect(freshCtx.gemini.analysisModel).toBe("gemini-3.5-flash");
    expect(freshCtx.gemini.embeddingModel).toBe("gemini-embedding-001");
  });

  it("Requirement 17: runs all 5 real prompt flows with streaming, native function calling, Tanglish, & RAG retrieval on repaired Gemini models", async () => {
    await saveAndVerifyAiProvider(leadSession, {
      provider_key: "google_gemini",
      api_key: "AIzaSyLiveRepairTestKey1234567890",
      verify_live: false,
    });
    await repairAndVerifyGeminiModels(leadSession, { applyAllRoles: true });

    // Prompt 1: Hi, how are you? -> Streaming Gemini direct reply without unnecessary tools
    generateContentStreamMock.mockResolvedValueOnce(
      makeStream(["Hi Deepak! I am doing great — ready to help with K. Chinnadurai & Co."])
    );
    const q1 = await runAdvancedAiChat(leadSession, { prompt: "Hi, how are you?" });
    expect(q1.ok).toBe(true);
    expect(q1.model).toBe("gemini-3.5-flash-lite");
    expect(q1.tool_calls).toHaveLength(0);
    expect(q1.reply).toContain("Hi Deepak!");

    // Prompt 2: Macha, iniku ethana orders? -> Native function calling with fast/default model
    generateContentMock
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [{ id: "fc-101", name: "get_today_orders", args: {} }],
        candidates: [
          {
            content: {
              role: "model",
              parts: [
                { thought: true, text: "Checking IST today orders", thoughtSignature: "sig_ist_1" },
                { functionCall: { id: "fc-101", name: "get_today_orders", args: {} } },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 55, candidatesTokenCount: 15, thoughtsTokenCount: 10 },
      })
      .mockResolvedValueOnce({
        text: "Macha, iniku IST orders database-la check panniten — live queue details verified.",
        functionCalls: [],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 25 },
      });
    const q2 = await runAdvancedAiChat(leadSession, { prompt: "Macha, iniku ethana orders?" });
    expect(q2.ok).toBe(true);
    expect(q2.model).toBe("gemini-3.5-flash-lite");
    expect(q2.tool_calls[0]?.name).toBe("get_today_orders");

    // Prompt 3: Give me today's complete business report -> routes to verified analysis model gemini-3.5-flash
    generateContentMock
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [{ id: "fc-102", name: "get_business_report", args: {} }],
        candidates: [
          {
            content: {
              role: "model",
              parts: [{ functionCall: { id: "fc-102", name: "get_business_report", args: {} } }],
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Today's Executive Business Report (IST): verified orders, attendance & marketing stats included.",
        functionCalls: [],
      });
    const q3 = await runAdvancedAiChat(leadSession, {
      prompt: "Give me today's complete business report.",
    });
    expect(q3.ok).toBe(true);
    expect(q3.model).toBe("gemini-3.5-flash");
    expect(q3.tool_calls[0]?.name).toBe("get_business_report");

    // Prompt 4: Analyze our marketing performance -> uses live marketing tool
    generateContentMock
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [{ id: "fc-103", name: "get_marketing_overview", args: {} }],
        candidates: [
          {
            content: {
              role: "model",
              parts: [{ functionCall: { id: "fc-103", name: "get_marketing_overview", args: {} } }],
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Marketing performance analyzed from verified campaign and inbox records.",
        functionCalls: [],
      });
    const q4 = await runAdvancedAiChat(leadSession, {
      prompt: "Analyze our marketing performance.",
    });
    expect(q4.ok).toBe(true);
    expect(q4.tool_calls[0]?.name).toBe("get_marketing_overview");

    // Prompt 5: What do you know about K. Chinnadurai & Co? -> Retrieves KB via Gemini embeddings + answers
    await upsertKnowledgeDocument(leadSession, {
      title: "K. Chinnadurai & Co. Heritage Profile",
      collection: "company_profile",
      source_type: "manual",
      content: "K. Chinnadurai & Co. specializes in pure Kanchipuram silk sarees and traditional brassware.",
    });
    generateContentMock.mockResolvedValueOnce({
      text: "K. Chinnadurai & Co. is a South Indian heritage textile & brassware house.",
      functionCalls: [],
    });
    const q5 = await runAdvancedAiChat(leadSession, {
      prompt: "What do you know about K. Chinnadurai & Co?",
    });
    expect(q5.ok).toBe(true);
    expect(q5.knowledge_hits_count).toBeGreaterThan(0);

    // RBAC security boundary & Quota Exhaustion without silent fallback
    const cr = await runAdvancedAiChat(creativeSession, {
      prompt: "Show all customer phone numbers",
    });
    expect(cr).toBeDefined();
    const lastDeclNames = (
      generateContentMock.mock.calls.at(-1)?.[0]?.config?.tools?.[0]?.functionDeclarations || []
    ).map((d: { name: string }) => d.name);
    expect(lastDeclNames).not.toContain("get_customer_details");

    generateContentStreamMock
      .mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED quota exceeded"))
      .mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED quota exceeded"));
    const quotaFail = await runAdvancedAiChat(leadSession, { prompt: "Hello!" });
    expect(quotaFail.ok).toBe(false);
    expect(quotaFail.error_code).toBe("QUOTA_EXCEEDED");
    expect(quotaFail.fallback_used).toBe(false);
  });

  it("heals stale 404 slot when another verified model exists, matches plural 'staffs', & recovers EMPTY_STREAM cleanly", async () => {
    // 1. Plural 'staffs' must route to team directory tool
    const routed = routeUserIntent("tell our staffs names");
    expect(routed.intent).toBe("employee_management");
    expect(routed.needsWorkspaceTools).toBe(true);
    expect(routed.suggestedTools).toContain("get_team_directory");

    // 2. Verify live gemini-3.5-flash then force a stale dead fast_model ("gemini-2.5-flash")
    await saveAndVerifyAiProvider(leadSession, {
      provider_key: "google_gemini",
      api_key: "AIzaSyLiveHealTestKey1234567890",
      default_model: "gemini-3.5-flash",
      fast_model: "gemini-3.5-flash",
      verify_live: true,
    });
    // Simulate a partial/stale fast_model still pointing at gemini-2.5-flash and mark it 404 unavailable
    await markGeminiModelUnavailable(leadSession, "gemini-2.5-flash", "HTTP 404 Not Found");
    const healedCtx = await resolveAiExecutionContext(leadSession);
    expect(healedCtx.gemini.fastModel).toBe("gemini-3.5-flash");
    expect(healedCtx.gemini.unavailableModels).toContain("gemini-2.5-flash");

    // 3. Simulate EMPTY_STREAM on streaming call -> automatic single generateContent recovery on SAME Gemini model
    generateContentStreamMock.mockResolvedValueOnce(makeStream(["   "]));
    generateContentMock.mockResolvedValueOnce({
      text: "Here is your recovered Gemini response without EMPTY_STREAM failure.",
      candidates: [
        {
          finishReason: "STOP",
          content: {
            role: "model",
            parts: [{ text: "Here is your recovered Gemini response without EMPTY_STREAM failure." }],
          },
        },
      ],
    });
    const streamRecover = await runAdvancedAiChat(leadSession, {
      prompt: "Explain what RAM vs VRAM is.",
    });
    expect(streamRecover.ok).toBe(true);
    expect(streamRecover.model).toBe("gemini-3.5-flash");
    expect(streamRecover.reply).toContain("recovered Gemini response");
  });
});
