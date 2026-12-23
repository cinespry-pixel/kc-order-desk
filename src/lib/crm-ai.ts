import { buildKnowledgePromptContext, KC_COMPANY_KB } from "@/lib/crm-knowledge";
import type { CrmMessage } from "@/lib/crm-store";

export interface CrmAiSuggestion {
  provider: "gemini" | "groq" | "kb_rules";
  suggested_reply: string;
  summary: string;
  intent:
    | "order_tracking"
    | "partial_cod"
    | "store_info"
    | "customization"
    | "return_refund"
    | "complaint"
    | "product_inquiry"
    | "general";
  sentiment: "positive" | "neutral" | "frustrated" | "urgent";
  requires_human_approval: boolean;
  approval_reason: string | null;
}

export function detectIntentAndSentiment(text: string): {
  intent: CrmAiSuggestion["intent"];
  sentiment: CrmAiSuggestion["sentiment"];
  requiresHumanApproval: boolean;
  approvalReason: string | null;
} {
  const lower = text.toLowerCase();

  let sentiment: CrmAiSuggestion["sentiment"] = "neutral";
  if (/angry|worst|cheat|scam|terrible|disappointed|bad service|refund now|urgent|asap/i.test(lower)) {
    sentiment = "urgent";
  } else if (/delay|late|damaged|wrong|issue|problem|missing|not received/i.test(lower)) {
    sentiment = "frustrated";
  } else if (/thank|super|love|great|awesome|nandri|nice|beautiful/i.test(lower)) {
    sentiment = "positive";
  }

  let intent: CrmAiSuggestion["intent"] = "general";
  let requiresHumanApproval = false;
  let approvalReason: string | null = null;

  if (/refund|return|exchange|damaged|defective|wrong item/i.test(lower)) {
    intent = "return_refund";
    requiresHumanApproval = true;
    approvalReason = "Refund, return, or damaged-item claim requires human approval.";
  } else if (/complaint|cheat|scam|worst|bad|disappointed|not happy/i.test(lower)) {
    intent = "complaint";
    requiresHumanApproval = true;
    approvalReason = "Sensitive customer complaint requires human review before sending.";
  } else if (/track|where.*order|status|dispatch|ship|india post|parcel|barcode/i.test(lower)) {
    intent = "order_tracking";
  } else if (/cod|cash on delivery|partial|advance|199/i.test(lower)) {
    intent = "partial_cod";
  } else if (/branch|store|address|location|timing|chennai|eral|thiruchendur|thoothukudi|tirunelveli|dindigul/i.test(lower)) {
    intent = "store_info";
  } else if (/pre.?pleat|stitch|tailor|blouse|gift|wrap|fall|pico|zip/i.test(lower)) {
    intent = "customization";
  } else if (/price|saree|silk|available|stock|video call/i.test(lower)) {
    intent = "product_inquiry";
  }

  if (sentiment === "urgent" && !requiresHumanApproval) {
    requiresHumanApproval = true;
    approvalReason = "Urgent customer sentiment detected — please review before sending.";
  }

  return { intent, sentiment, requiresHumanApproval, approvalReason };
}

function buildRuleBasedFallback(
  lastCustomerMessage: string,
  orderContext?: string
): CrmAiSuggestion {
  const det = detectIntentAndSentiment(lastCustomerMessage);
  const isTamil = /[\u0B80-\u0BFF]|vanakkam|venum|evlo|eppo|iruka|sollunga/i.test(
    lastCustomerMessage
  );

  let reply = "";
  switch (det.intent) {
    case "order_tracking":
      reply = orderContext
        ? `Vanakkam! Here is your latest order update: ${orderContext}. Track anytime on India Post: ${KC_COMPANY_KB.tracking_portal}`
        : `Vanakkam! Please share your Order Number (e.g., #2598) so we can check your exact India Post tracking status immediately.`;
      break;
    case "partial_cod":
      reply = isTamil
        ? "வணக்கம்! ₹5,000-க்கு கீழ் உள்ள non-customizable ஆர்டர்களுக்கு Partial COD உண்டு (₹199 UPI advance + மீதி delivery போது). மேலும் விவரங்களுக்கு தொடர்பு கொள்ளவும்!"
        : KC_COMPANY_KB.policies.cod;
      break;
    case "store_info":
      reply = `Vanakkam! We have 6 showrooms across Tamil Nadu: Eral (04630-271254), Thiruchendur (04639-242777), Thoothukudi (0461-2111111), Chennai Velachery (044-21111111), Tirunelveli (0462-2111111), and Dindigul (0451-2222222).`;
      break;
    case "customization":
      reply = KC_COMPANY_KB.policies.customization;
      break;
    case "return_refund":
    case "complaint":
      reply =
        "Vanakkam! We are sorry for the inconvenience. Our team lead has been notified and will review your order and reply personally very shortly.";
      break;
    case "product_inquiry":
      reply = `Vanakkam! Browse our latest sarees at ${KC_COMPANY_KB.website} or book a live Video Call Shopping session on WhatsApp at ${KC_COMPANY_KB.whatsapp}.`;
      break;
    default:
      reply = KC_COMPANY_KB.quick_replies[0].text;
  }

  return {
    provider: "kb_rules",
    suggested_reply: reply,
    summary: `Intent: ${det.intent.replace("_", " ")} · Sentiment: ${det.sentiment}`,
    intent: det.intent,
    sentiment: det.sentiment,
    requires_human_approval: det.requiresHumanApproval,
    approval_reason: det.approvalReason,
  };
}

/**
 * Generates an AI reply suggestion grounded strictly in KC Knowledge Base + real Shopify orders.
 * Uses Gemini (GEMINI_API_KEY) or Groq (GROQ_API_KEY) when configured; falls back cleanly to KB rules.
 */
export async function generateCrmAiSuggestion(params: {
  messages: CrmMessage[];
  orderContext?: string;
}): Promise<CrmAiSuggestion> {
  const lastInbound =
    [...params.messages].reverse().find((m) => m.direction === "inbound")?.text || "";
  const det = detectIntentAndSentiment(lastInbound);
  const transcript = params.messages
    .slice(-10)
    .map((m) => `${m.sender_type.toUpperCase()}: ${m.text}`)
    .join("\n");

  const systemPrompt = `${buildKnowledgePromptContext()}\n\nVERIFIED ORDER CONTEXT:\n${
    params.orderContext || "No linked Shopify order found."
  }\n\nReturn concise JSON: {"suggested_reply":"...","summary":"1 short line"}`;

  // Try Gemini first
  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: `${systemPrompt}\n\nCONVERSATION:\n${transcript}` }],
              },
            ],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(raw) as { suggested_reply?: string; summary?: string };
        if (parsed.suggested_reply) {
          return {
            provider: "gemini",
            suggested_reply: parsed.suggested_reply,
            summary: parsed.summary || `Intent: ${det.intent}`,
            intent: det.intent,
            sentiment: det.sentiment,
            requires_human_approval: det.requiresHumanApproval,
            approval_reason: det.approvalReason,
          };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Try Groq fallback
  if (process.env.GROQ_API_KEY) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: transcript },
          ],
        }),
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json?.choices?.[0]?.message?.content || "";
        const parsed = JSON.parse(raw) as { suggested_reply?: string; summary?: string };
        if (parsed.suggested_reply) {
          return {
            provider: "groq",
            suggested_reply: parsed.suggested_reply,
            summary: parsed.summary || `Intent: ${det.intent}`,
            intent: det.intent,
            sentiment: det.sentiment,
            requires_human_approval: det.requiresHumanApproval,
            approval_reason: det.approvalReason,
          };
        }
      }
    } catch {
      // Fall through to deterministic KB rules
    }
  }

  return buildRuleBasedFallback(lastInbound, params.orderContext);
}
