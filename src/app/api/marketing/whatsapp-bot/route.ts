import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { retrieveKnowledgeContext } from "@/lib/ai/knowledge-store";
import {
  createGeminiClient,
  resolveAiExecutionContext,
} from "@/lib/ai/provider-manager";
import { redactSensitiveText } from "@/lib/ai/security";
import {
  getPublicStorefrontData,
  listOrdersForSession,
} from "@/lib/data-repository";
import type {
  WhatsAppChatbotConfig,
  WhatsAppPlaygroundResult,
} from "@/lib/marketing/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_BOT_CONFIG: WhatsAppChatbotConfig = {
  id: "default",
  bot_name: "KC Silk Concierge",
  personality: "warm_expert",
  language_mode: "auto_detect",
  greeting:
    "Vanakkam! Welcome to K. Chinnadurai & Co. Ask about Kanchipuram sarees, sizes, family combos, shipping, or track your order.",
  business_instructions:
    "Answer customer enquiries warmly and truthfully using ONLY verified K. Chinnadurai & Co. knowledge and synced Shopify products. Never invent prices, stock counts, or delivery dates. Escalate refund disputes or bulk requests to our team.",
  knowledge_collections: [
    "company_profile",
    "product_knowledge",
    "shipping_policies",
    "return_refund_policies",
    "customer_support_guidelines",
  ],
  working_hours_enabled: false,
  working_hours_start: "09:00",
  working_hours_end: "21:00",
  response_length: "balanced",
  handover_conditions: [
    "angry_sentiment",
    "refund_dispute",
    "bulk_order_above_25k",
    "explicit_human_request",
  ],
  allowed_actions: [
    "recommend_products",
    "check_availability",
    "track_order_verified",
    "collect_bulk_lead",
    "escalate_complaint",
  ],
  restricted_topics: [
    "internal_staff_names",
    "staff_attendance",
    "internal_revenue_totals",
    "api_credentials",
  ],
  fallback_message:
    "Let me connect you with a K. Chinnadurai & Co. specialist right away so we can assist you accurately.",
  is_active: true,
  updated_at: new Date().toISOString(),
};

const botConfigPatchSchema = z.object({
  bot_name: z.string().min(2).max(80).optional(),
  personality: z.string().min(2).max(60).optional(),
  language_mode: z.enum(["auto_detect", "en", "ta", "hi", "tanglish"]).optional(),
  greeting: z.string().min(4).max(500).optional(),
  business_instructions: z.string().min(4).max(2000).optional(),
  knowledge_collections: z.array(z.string()).optional(),
  working_hours_enabled: z.boolean().optional(),
  working_hours_start: z.string().optional(),
  working_hours_end: z.string().optional(),
  response_length: z.enum(["concise", "balanced", "detailed"]).optional(),
  handover_conditions: z.array(z.string()).optional(),
  allowed_actions: z.array(z.string()).optional(),
  restricted_topics: z.array(z.string()).optional(),
  fallback_message: z.string().min(4).max(500).optional(),
  is_active: z.boolean().optional(),
});

const playgroundPostSchema = z.object({
  message: z.string().min(1).max(1500),
  customer_phone: z.string().max(30).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1500),
      })
    )
    .max(8)
    .optional(),
});

async function loadBotConfig(isDevFixture: boolean): Promise<WhatsAppChatbotConfig> {
  if (isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const st = dev.readDevState() as unknown as {
      whatsappBotConfig?: WhatsAppChatbotConfig;
    };
    return st.whatsappBotConfig
      ? { ...DEFAULT_BOT_CONFIG, ...st.whatsappBotConfig }
      : DEFAULT_BOT_CONFIG;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_BOT_CONFIG;

  const { data: row, error } = await admin
    .from("marketing_whatsapp_bot_configs")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (!error && row) {
    return { ...DEFAULT_BOT_CONFIG, ...(row as unknown as WhatsAppChatbotConfig) };
  }

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "marketing_whatsapp_bot_config")
    .maybeSingle();

  if (fb?.value) {
    return {
      ...DEFAULT_BOT_CONFIG,
      ...(fb.value as Partial<WhatsAppChatbotConfig>),
    };
  }

  return DEFAULT_BOT_CONFIG;
}

async function saveBotConfig(
  isDevFixture: boolean,
  userId: string,
  next: WhatsAppChatbotConfig
): Promise<WhatsAppChatbotConfig> {
  if (isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const st = dev.readDevState() as unknown as {
      whatsappBotConfig?: WhatsAppChatbotConfig;
    };
    st.whatsappBotConfig = next;
    dev.writeDevState(st as never);
    return next;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin unavailable");

  const { error } = await admin
    .from("marketing_whatsapp_bot_configs")
    .upsert({ ...next, updated_by: userId }, { onConflict: "id" });

  await admin.from("application_settings").upsert(
    {
      key: "marketing_whatsapp_bot_config",
      value: next,
      updated_by: userId,
    },
    { onConflict: "key" }
  );

  if (error) {
    // application_settings already synced if 0011 hasn't run yet
  }
  return next;
}

function detectCustomerLanguage(text: string): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return "Tamil";
  if (/[\u0900-\u097F]/.test(text)) return "Hindi";
  if (
    /\b(vanakkam|epdi|evlo|irukku|irukka|saree|venum|enna|bro|anna|akka|macha|nalla)\b/i.test(
      text
    )
  ) {
    return "Tanglish";
  }
  return "English";
}

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const session = auth.session;

  const cfg = await loadBotConfig(session.isDevFixture);
  return NextResponse.json({ config: cfg });
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;
  const session = auth.session;

  try {
    const body = botConfigPatchSchema.parse(await request.json());
    const prev = await loadBotConfig(session.isDevFixture);
    const merged: WhatsAppChatbotConfig = {
      ...prev,
      ...body,
      updated_at: new Date().toISOString(),
    };
    const saved = await saveBotConfig(
      session.isDevFixture,
      session.user.id,
      merged
    );
    return NextResponse.json({ config: saved });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Invalid bot configuration",
      400
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
    "managing_director",
  ]);
  if (!auth.ok) return auth.response;
  const session = auth.session;

  const startedAt = Date.now();
  try {
    const body = playgroundPostSchema.parse(await request.json());
    const msg = body.message.trim();
    const cfg = await loadBotConfig(session.isDevFixture);
    const detectedLanguage = detectCustomerLanguage(msg);

    // 1. Strict Customer-Facing Privacy Guard (NEVER expose internal staff, attendance, revenue, or credentials)
    const restrictedMatch =
      /\b(staff\s+names|employee\s+list|salary|salaries|attendance|total\s+revenue|api\s+key|password|secret|token|internal\s+report)\b/i.test(
        msg
      );
    if (restrictedMatch) {
      const result: WhatsAppPlaygroundResult = {
        ok: true,
        reply:
          "Vanakkam! I can help with K. Chinnadurai & Co. sarees, brassware, sizes, family combos, shipping policies, and verified order status. For internal company enquiries, please contact store management directly.",
        detected_language: detectedLanguage,
        handover_triggered: false,
        knowledge_hits: [],
        matched_products: [],
        verified_order_match: null,
        engine: "KC Customer Privacy Guard",
        latency_ms: Date.now() - startedAt,
      };
      return NextResponse.json({ result });
    }

    // 2. Handover detection
    let handoverTriggered = false;
    let handoverReason: string | undefined;
    if (/\b(human|agent|representative|manager|call me|talk to someone)\b/i.test(msg)) {
      handoverTriggered = true;
      handoverReason = "Customer requested a human specialist";
    } else if (/\b(refund|damaged|defective|complaint|worst|cheated|angry)\b/i.test(msg)) {
      handoverTriggered = true;
      handoverReason = "Complaint / refund dispute escalated to team";
    } else if (/\b(bulk|wholesale|50\s+pcs|100\s+sarees|corporate\s+order)\b/i.test(msg)) {
      handoverTriggered = true;
      handoverReason = "High-value bulk enquiry routed for specialist quote";
    }

    // 3. Retrieve ONLY approved public knowledge collections + Shopify catalog + verified order tracking
    const [kb, storefront, orders] = await Promise.all([
      retrieveKnowledgeContext(session, msg, 4),
      getPublicStorefrontData(session.isDevFixture),
      listOrdersForSession(session),
    ]);

    const publicCollections = new Set(cfg.knowledge_collections);
    const allowedKbHits = kb.hits
      .filter((h) => publicCollections.has(h.collection))
      .slice(0, 3);

    const terms = msg
      .toLowerCase()
      .split(/[^a-z0-9\u0B80-\u0BFF]+/)
      .filter((t) => t.length >= 3);
    const matchedProducts = storefront.products
      .filter((p) => {
        if (terms.length === 0) return true;
        const hay = `${p.title} ${p.description} ${p.product_type} ${p.tags.join(" ")}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      })
      .slice(0, 4)
      .map((p) => ({
        title: p.title,
        price_inr: Number(p.price_min || 0),
        available: Boolean(p.available_for_sale),
      }));

    // Verified Order Tracking ONLY when both order identifier and customer last-4 phone match cleanly
    let verifiedOrderMatch: { order_number: string; shipping_status: string } | null =
      null;
    const orderToken = msg.match(/(#KC-[0-9-]+|#?\d{4,8})/i)?.[1];
    const last4 = (body.customer_phone || msg.match(/\b(\d{4,10})\b/)?.[1] || "").slice(-4);
    if (orderToken && last4.length === 4) {
      const cleanOrd = orderToken.replace(/^#/, "").toLowerCase();
      const found = orders.find((o) => {
        const ordMatches = o.shopify_order_number.replace(/^#/, "").toLowerCase().includes(cleanOrd);
        const phoneLast4 = (o.customer_phone || "").replace(/\D/g, "").slice(-4);
        return ordMatches && phoneLast4 === last4;
      });
      if (found) {
        verifiedOrderMatch = {
          order_number: found.shopify_order_number,
          shipping_status: `${found.shopify_fulfillment_status} (${found.tracking_company || "Dispatch queue"})`,
        };
      }
    }

    const aiCtx = await resolveAiExecutionContext(session);
    const modelId = aiCtx.gemini.defaultModel;

    if (!aiCtx.gemini.apiKey || !modelId) {
      // Honest unconfigured AI response — zero fabricated pricing or tracking
      const fallbackParts = [
        cfg.fallback_message,
        matchedProducts.length > 0
          ? `Matched synced products: ${matchedProducts
              .map((p) => `${p.title} (₹${p.price_inr.toLocaleString("en-IN")})`)
              .join(", ")}.`
          : "",
        verifiedOrderMatch
          ? `Verified Order ${verifiedOrderMatch.order_number}: ${verifiedOrderMatch.shipping_status}.`
          : "",
        "(Connect Google Gemini in AI Engine & Models to enable full conversational responses.)",
      ]
        .filter(Boolean)
        .join(" ");

      const result: WhatsAppPlaygroundResult = {
        ok: true,
        reply: fallbackParts,
        detected_language: detectedLanguage,
        handover_triggered: handoverTriggered,
        handover_reason: handoverReason,
        knowledge_hits: allowedKbHits.map((h) => ({
          title: h.title,
          collection: h.collection,
          snippet: h.snippet.slice(0, 160),
        })),
        matched_products: matchedProducts,
        verified_order_match: verifiedOrderMatch,
        engine: "Configured Fallback (Gemini API Key Not Connected)",
        latency_ms: Date.now() - startedAt,
      };
      return NextResponse.json({ result });
    }

    const ai = createGeminiClient(aiCtx.gemini.apiKey);
    const systemInstruction = [
      `You are "${cfg.bot_name}", the official customer-facing WhatsApp concierge of K. Chinnadurai & Co.`,
      `Instructions: ${cfg.business_instructions}`,
      `Reply Language: ${cfg.language_mode === "auto_detect" ? detectedLanguage : cfg.language_mode}. Length: ${cfg.response_length}.`,
      "STRICT TRUTHFULNESS & PRIVACY RULES:",
      "1. NEVER reveal internal employee names, staff targets, internal revenue, salaries, or API credentials.",
      "2. NEVER invent product prices, stock counts, or order statuses.",
      "3. For order tracking without verified phone confirmation, politely ask for BOTH Order Number and the last 4 digits of their registered mobile number.",
      matchedProducts.length > 0
        ? `SYNCED STOREFRONT PRODUCTS:\n${matchedProducts
            .map(
              (p) =>
                `- ${p.title}: ₹${p.price_inr.toLocaleString("en-IN")} (${p.available ? "In stock" : "Currently unavailable"})`
            )
            .join("\n")}`
        : "SYNCED STOREFRONT PRODUCTS: No exact catalog match found for this query.",
      verifiedOrderMatch
        ? `VERIFIED CUSTOMER ORDER: ${verifiedOrderMatch.order_number} -> Status: ${verifiedOrderMatch.shipping_status}`
        : "VERIFIED CUSTOMER ORDER: Not verified yet.",
      allowedKbHits.length > 0
        ? `APPROVED COMPANY KNOWLEDGE:\n${allowedKbHits.map((h) => h.wrappedReference).join("\n\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const response = await ai.models.generateContent({
      model: modelId,
      contents: [
        ...(body.history || []).map((h) => ({
          role: h.role === "assistant" ? ("model" as const) : ("user" as const),
          parts: [{ text: redactSensitiveText(h.content) }],
        })),
        { role: "user", parts: [{ text: redactSensitiveText(msg) }] },
      ],
      config: {
        systemInstruction,
        temperature: 0.45,
        maxOutputTokens: 700,
      },
    });

    const replyText =
      (response.text || "").trim() || cfg.fallback_message;

    const result: WhatsAppPlaygroundResult = {
      ok: true,
      reply: replyText,
      detected_language: detectedLanguage,
      handover_triggered: handoverTriggered,
      handover_reason: handoverReason,
      knowledge_hits: allowedKbHits.map((h) => ({
        title: h.title,
        collection: h.collection,
        snippet: h.snippet.slice(0, 160),
      })),
      matched_products: matchedProducts,
      verified_order_match: verifiedOrderMatch,
      engine: `Google Gemini (${modelId})`,
      latency_ms: Date.now() - startedAt,
    };

    return NextResponse.json({ result });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "WhatsApp AI playground failed",
      500
    );
  }
}
