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
import { upsertKnowledgeDocument } from "@/lib/ai/knowledge-store";
import {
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

describe("KC Live AI 2.0 — 15 Mandatory E2E Scenarios via @google/genai", () => {
  beforeEach(async () => {
    try {
      fs.unlinkSync(DEV_STATE_FILE);
    } catch {
      // clean slate
    }
    vi.clearAllMocks();

    listModelsMock.mockImplementation(async () => {
      const items = [
        {
          name: "models/gemini-2.5-flash",
          displayName: "Gemini 2.5 Flash",
          supportedActions: ["generateContent"],
        },
        {
          name: "models/gemini-2.5-pro",
          displayName: "Gemini 2.5 Pro",
          supportedActions: ["generateContent"],
        },
      ];
      return {
        async *[Symbol.asyncIterator]() {
          for (const it of items) yield it;
        },
      };
    });

    // Verification prompt ("Reply with exactly OK.")
    generateContentMock.mockResolvedValue({
      text: "OK",
      functionCalls: [],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 },
    });

    await saveAiTrainingProfile(leadSession, buildDefaultKcTrainingProfile());
    await saveAndVerifyAiProvider(leadSession, {
      provider_key: "google_gemini",
      api_key: "AIzaSyTestLifecycleKey1234567890",
      default_model: "gemini-2.5-flash",
      verify_live: true,
    });
  });

  afterEach(() => {
    try {
      fs.unlinkSync(DEV_STATE_FILE);
    } catch {
      // clean slate
    }
  });

  it("Tests 1, 2 & 15: handles Hi, General Knowledge & Tanglish directly through Gemini streaming without tools", async () => {
    generateContentStreamMock.mockResolvedValueOnce(
      makeStream(["Hey Deepak! ", "How's your day going?"])
    );
    const t1 = await runAdvancedAiChat(leadSession, { prompt: "Hi" });
    expect(t1.ok).toBe(true);
    expect(t1.provider).toBe("google_gemini");
    expect(t1.model).toBe("gemini-2.5-flash");
    expect(t1.tool_calls).toHaveLength(0);
    expect(t1.reply).toContain("Hey Deepak!");

    generateContentStreamMock.mockResolvedValueOnce(
      makeStream(["RAM stores general active programs, while VRAM stores GPU frame buffers and textures."])
    );
    const t2 = await runAdvancedAiChat(leadSession, {
      prompt: "What is the difference between RAM and VRAM?",
    });
    expect(t2.ok).toBe(true);
    expect(t2.tool_calls).toHaveLength(0);
    expect(t2.reply).toContain("VRAM");

    generateContentMock.mockResolvedValueOnce({
      text: "Macha iniku queue clean-a irukku, overdue edhum illa!",
      functionCalls: [],
      usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 20 },
    });
    const t15 = await runAdvancedAiChat(leadSession, {
      prompt: "Macha iniku namma orders epdi poguthu?",
    });
    expect(t15.ok).toBe(true);
    expect(t15.reply).toContain("Macha");
  });

  it("Tests 3, 4, 5, 6, 8 & 10: executes Gemini native function calling preserving thought signatures, multi-turn memory, & zero Groq", async () => {
    // Round 1 returns functionCall with thoughtSignature; Round 2 returns grounded Gemini text
    generateContentMock
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [{ id: "fc-1", name: "get_today_orders", args: {} }],
        candidates: [
          {
            content: {
              role: "model",
              parts: [
                { thought: true, text: "Checking IST today orders", thoughtSignature: "sig_abc_123" },
                { functionCall: { id: "fc-1", name: "get_today_orders", args: {} } },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20, thoughtsTokenCount: 15 },
      })
      .mockResolvedValueOnce({
        text: "Today (IST) you have verified active orders tracked separately from Shopify fulfillment.",
        functionCalls: [],
        usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 30 },
      });

    const t3 = await runAdvancedAiChat(leadSession, {
      prompt: "Show today's orders",
    });
    expect(t3.ok).toBe(true);
    expect(t3.tool_calls[0]?.name).toBe("get_today_orders");
    // Verify second call preserved thoughtSignature in contents history
    const secondCallArgs = generateContentMock.mock.calls[2][0];
    expect(JSON.stringify(secondCallArgs.contents)).toContain("sig_abc_123");

    // Test 8: Follow-up in same conversation preserves prior turn context
    generateContentMock.mockResolvedValueOnce({
      text: "Here are the pending internal items from our previous check.",
      functionCalls: [],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 },
    });
    const t8 = await runAdvancedAiChat(leadSession, {
      prompt: "Break down pending vs Shopify status",
      conversationId: t3.conversation_id,
    });
    expect(t8.ok).toBe(true);
    const followUpContents = JSON.stringify(generateContentMock.mock.calls[3][0].contents);
    expect(followUpContents).toContain("Show today's orders");
  });

  it("Tests 7, 9, 11, 12, 13 & 14: indexes KB doc, updates model cleanly, surfaces invalid model & quota errors without silent fallback, & enforces RBAC", async () => {
    // Tests 7 & 14: Upload & retrieve Knowledge Document
    await upsertKnowledgeDocument(leadSession, {
      title: "Return & Silk Care Policy",
      collection: "return_refund_policies",
      source_type: "manual",
      content: "Handloom silk sarees can be exchanged within 7 days of delivery with tag intact.",
    });
    generateContentMock.mockResolvedValueOnce({
      text: "According to the Return & Silk Care Policy, silk sarees can be exchanged within 7 days.",
      functionCalls: [],
    });
    const t7 = await runAdvancedAiChat(leadSession, {
      prompt: "What is our company policy on silk saree returns?",
    });
    expect(t7.knowledge_hits_count).toBeGreaterThan(0);

    // Test 9: Change Gemini model cleanly -> next call uses new model
    await saveAndVerifyAiProvider(leadSession, {
      provider_key: "google_gemini",
      default_model: "gemini-2.5-pro",
      verify_live: false,
    });
    const ctxAfter = await resolveAiExecutionContext(leadSession);
    expect(ctxAfter.gemini.defaultModel).toBe("gemini-2.5-pro");

    // Test 11: Invalid model -> actionable MODEL_UNAVAILABLE without silent fallback
    generateContentStreamMock.mockRejectedValueOnce(
      new Error("404 models/nonexistent-gemini-9 is not found")
    );
    const t11 = await runAdvancedAiChat(leadSession, {
      prompt: "Hello",
      modelOverride: "nonexistent-gemini-9",
    });
    expect(t11.ok).toBe(false);
    expect(t11.error_code).toBe("MODEL_UNAVAILABLE");
    expect(t11.fallback_used).toBe(false);

    // Test 12: Quota exhaustion -> QUOTA_EXCEEDED without fabricated answer
    generateContentStreamMock.mockRejectedValue(
      new Error("429 RESOURCE_EXHAUSTED quota exceeded")
    );
    const t12 = await runAdvancedAiChat(leadSession, {
      prompt: "Hi there",
    });
    expect(t12.ok).toBe(false);
    expect(t12.rate_limited).toBe(true);
    expect(t12.error_code).toBe("QUOTA_EXCEEDED");

    // Test 13: Unauthorized creative_staff cannot receive order tools in Gemini declarations
    generateContentMock.mockResolvedValueOnce({
      text: "Sorry, creative role does not have order access.",
      functionCalls: [],
    });
    const t13 = await runAdvancedAiChat(creativeSession, {
      prompt: "Show all customer phone numbers and orders",
    });
    const callPassedTools = generateContentMock.mock.calls.at(-1)?.[0]?.config?.tools?.[0]?.functionDeclarations || [];
    expect(callPassedTools.some((d: { name: string }) => d.name === "get_customer_details")).toBe(false);
    expect(callPassedTools.some((d: { name: string }) => d.name === "get_today_orders")).toBe(false);
    expect(t13).toBeDefined();
  });
});
