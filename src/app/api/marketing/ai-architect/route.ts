import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  createGeminiClient,
  resolveAiExecutionContext,
} from "@/lib/ai/provider-manager";
import { redactSensitiveText } from "@/lib/ai/security";
import { buildMarketingCapabilityMatrix } from "@/lib/marketing/capabilities";
import {
  listInboxThreads,
  listMarketingCampaigns,
  listMarketingContactsAndSegments,
  listMarketingProviders,
} from "@/lib/marketing/store";
import type { CustomerOpportunityItem } from "@/lib/marketing/types";

const requestSchema = z.object({
  mode: z.enum([
    "automation",
    "campaign",
    "social_copy",
    "email_copy",
    "opportunities",
  ]),
  prompt: z.string().max(1500).optional(),
  channel: z.string().max(40).optional(),
  language: z.enum(["en", "ta", "tanglish", "hi"]).optional(),
});

function buildDeterministicFlowDraft(prompt: string) {
  const lower = prompt.toLowerCase();
  const isIgComment = /instagram|comment|reel|price/i.test(lower);
  const keywordMatch = prompt.match(/\b([A-Z]{3,10})\b/)?.[1] || "PRICE";

  return {
    name: isIgComment
      ? `IG ${keywordMatch} Comment-to-DM Draft`
      : "AI Draft: Multi-Channel Customer Journey",
    description: `Draft generated from prompt: "${prompt.slice(0, 140)}". Requires human review before publishing.`,
    trigger_type: isIgComment ? "instagram_comment" : "whatsapp_message",
    requires_review: true,
    nodes: [
      {
        id: "n-1",
        type: "trigger" as const,
        label: isIgComment
          ? `Instagram Reel Comment (${keywordMatch})`
          : "Incoming Customer Message",
        config: { keyword: keywordMatch },
        x: 60,
        y: 80,
      },
      {
        id: "n-2",
        type: "condition" as const,
        label: "Verify Opt-In & Eligibility",
        config: { require_consent: true },
        x: 310,
        y: 80,
      },
      {
        id: "n-3",
        type: "action" as const,
        label: isIgComment
          ? "Send Product Link & Ask Size"
          : "Share Shopify Product Card (Gemini)",
        config: { channel: isIgComment ? "instagram" : "whatsapp" },
        x: 560,
        y: 80,
      },
      {
        id: "n-4",
        type: "action" as const,
        label: "Assign Sales Team on Reply",
        config: { assign_mode: "round_robin" },
        x: 810,
        y: 80,
      },
    ],
    edges: [
      { id: "e-1", source: "n-1", target: "n-2" },
      { id: "e-2", source: "n-2", target: "n-3", label: "Eligible" },
      { id: "e-3", source: "n-3", target: "n-4", label: "Replied" },
    ],
  };
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const session = auth.session;

  try {
    const body = requestSchema.parse(await request.json());

    if (body.mode === "opportunities") {
      const [{ contacts, segments }, { conversations }, providers] =
        await Promise.all([
          listMarketingContactsAndSegments(session),
          listInboxThreads(session),
          listMarketingProviders(session),
        ]);

      const unanswered = conversations.filter(
        (c) => c.unread_count > 0 || c.status === "open"
      );
      const abandoned = contacts.filter(
        (c) => c.tags.includes("abandoned_checkout") && !c.suppressed
      );
      const bulkLeads = contacts.filter(
        (c) =>
          (c.tags.some((t) => /bulk|wedding/i.test(t)) || c.total_spent >= 15000) &&
          !c.suppressed
      );
      const repeatBuyers = contacts.filter((c) => c.total_orders >= 2 && !c.suppressed);

      const opportunities: CustomerOpportunityItem[] = [
        {
          id: "opp-unanswered",
          title: "Unanswered Customer Enquiries",
          category: "unanswered_enquiry",
          priority: unanswered.length > 0 ? "urgent" : "medium",
          verified_signal: `${unanswered.length} active or unread conversations currently waiting in Unified Inbox.`,
          ai_recommendation:
            "AI Prediction: Prioritize WhatsApp & Instagram replies within 15 minutes to lift conversion rate.",
          is_ai_prediction: true,
          count: unanswered.length,
          estimated_potential_inr: unanswered.length * 3400,
          action_label: "Open Unified Inbox",
          target_href: "/marketing/inbox",
        },
        {
          id: "opp-abandoned",
          title: "High-Intent Abandoned Checkouts",
          category: "abandoned_checkout",
          priority: "high",
          verified_signal: `${abandoned.length} verified CRM profiles tagged abandoned_checkout.`,
          ai_recommendation:
            "AI Prediction: Trigger 30-min reminder via approved WhatsApp utility template or Email sequence.",
          is_ai_prediction: true,
          count: abandoned.length,
          estimated_potential_inr: abandoned.length * 4850,
          action_label: "Open Recovery Flow",
          target_href: "/marketing/journeys",
        },
        {
          id: "opp-bulk",
          title: "Wedding & Bulk Family Combo Leads",
          category: "bulk_lead",
          priority: "high",
          verified_signal: `${bulkLeads.length} contacts match Wedding / VIP (₹15,000+ spent) CRM criteria.`,
          ai_recommendation:
            "AI Prediction: Route to senior sales specialist for personalized video call showcase.",
          is_ai_prediction: true,
          count: bulkLeads.length,
          estimated_potential_inr: bulkLeads.length * 12500,
          action_label: "View VIP Segment",
          target_href: "/marketing/audience",
        },
        {
          id: "opp-repeat",
          title: "Repeat Buyers for New Collection Launch",
          category: "repeat_collection",
          priority: "medium",
          verified_signal: `${repeatBuyers.length} verified repeat buyers across ${segments.length} CRM segments.`,
          ai_recommendation:
            "AI Prediction: Early preview WhatsApp broadcast + Email showcase raises repeat AOV cleanly.",
          is_ai_prediction: true,
          count: repeatBuyers.length,
          estimated_potential_inr: repeatBuyers.length * 5200,
          action_label: "Open Campaign Architect",
          target_href: "/marketing/campaigns",
        },
      ];

      return NextResponse.json({
        opportunities,
        capabilities: buildMarketingCapabilityMatrix(providers),
      });
    }

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return jsonError("Provide a goal or prompt for AI Architect.", 400);
    }

    const aiCtx = await resolveAiExecutionContext(session);
    const hasGemini = Boolean(aiCtx.gemini.apiKey && aiCtx.gemini.defaultModel);

    if (body.mode === "automation") {
      const draft = buildDeterministicFlowDraft(prompt);
      let rationale =
        "Generated from supported Marketing Flow nodes. Review permissions, trigger keywords, and consent checks before publishing.";

      if (hasGemini) {
        try {
          const ai = createGeminiClient(aiCtx.gemini.apiKey);
          const res = await ai.models.generateContent({
            model: aiCtx.gemini.defaultModel,
            contents: `Summarize a safe automation plan for K. Chinnadurai & Co. given goal: "${redactSensitiveText(prompt)}". Keep under 60 words and confirm Meta/consent guardrails.`,
            config: { temperature: 0.35, maxOutputTokens: 200 },
          });
          if (res.text?.trim()) rationale = res.text.trim();
        } catch {
          // keep deterministic rationale
        }
      }

      return NextResponse.json({
        draft,
        rationale,
        engine: hasGemini
          ? `Google Gemini (${aiCtx.gemini.defaultModel})`
          : "Structured Flow Planner",
      });
    }

    if (body.mode === "campaign") {
      const [{ segments }, campaigns] = await Promise.all([
        listMarketingContactsAndSegments(session),
        listMarketingCampaigns(session),
      ]);

      const repeatSeg =
        segments.find((s) => /repeat|family|vip/i.test(s.name)) || segments[0];

      let waDraft =
        "Vanakkam {{1}}! Celebrate with K. Chinnadurai & Co. Exclusive handloom silk sarees & family combos now ready. Reply SHOP to browse.";
      let emailSubject = "Handwoven Silk & Family Combo Heritage Collection";
      const emailHtml = `<h2>Vanakkam {{first_name}},</h2><p>Celebrate the season with pure Kanchipuram sarees crafted for families at K. Chinnadurai & Co.</p>`;
      let socialIdea =
        "Instagram Reel (Tamil + English): 15-sec showroom silk drape transition showing matching family combo pallus.";

      if (hasGemini) {
        try {
          const ai = createGeminiClient(aiCtx.gemini.apiKey);
          const res = await ai.models.generateContent({
            model: aiCtx.gemini.defaultModel,
            contents: `Create concise omnichannel campaign copy for K. Chinnadurai & Co. for goal: "${redactSensitiveText(prompt)}". Reply as plain sections separated by "---": 1) WhatsApp template under 220 chars 2) Email Subject 3) Social Reel Hook.`,
            config: { temperature: 0.6, maxOutputTokens: 450 },
          });
          const parts = (res.text || "").split("---").map((s) => s.trim());
          if (parts[0]) waDraft = parts[0].slice(0, 260);
          if (parts[1]) emailSubject = parts[1].replace(/^Email Subject:\s*/i, "").slice(0, 90);
          if (parts[2]) socialIdea = parts[2].slice(0, 240);
        } catch {
          // keep fallback draft copy cleanly
        }
      }

      return NextResponse.json({
        campaign_blueprint: {
          title: prompt.slice(0, 64),
          recommended_segment: repeatSeg?.name || "Repeat Customers",
          recommended_segment_id: repeatSeg?.id || null,
          whatsapp_template_draft: waDraft,
          email_subject_draft: emailSubject,
          email_html_draft: emailHtml,
          sms_draft: `KC Silk: ${waDraft.slice(0, 120)} OptOut`,
          social_reel_idea: socialIdea,
          schedule_suggestion: "Tomorrow 10:30 AM IST (Peak Showroom Engagement)",
          internal_tasks: [
            "Shoot 20-sec Tamil/English collection reel (Sakthi)",
            "Edit captions & color-grade reel (Sori Muthu)",
            "Confirm WhatsApp Meta template approval (Deepak)",
          ],
          existing_campaigns_count: campaigns.length,
          engine: hasGemini
            ? `Google Gemini (${aiCtx.gemini.defaultModel})`
            : "KC Campaign Blueprint Planner",
        },
      });
    }

    // social_copy or email_copy
    if (hasGemini) {
      const ai = createGeminiClient(aiCtx.gemini.apiKey);
      const langLabel =
        body.language === "ta"
          ? "natural Tamil script"
          : body.language === "tanglish"
            ? "modern Tanglish"
            : body.language === "hi"
              ? "natural Hindi"
              : "warm refined English";
      const res = await ai.models.generateContent({
        model: aiCtx.gemini.defaultModel,
        contents:
          body.mode === "social_copy"
            ? `Write an engaging ${langLabel} social media caption, short 3-line Reel hook/script, and 5 hashtags for K. Chinnadurai & Co. (Kanchipuram silk & brassware). Topic: ${redactSensitiveText(prompt)}`
            : `Write a high-converting ${langLabel} email subject line and clean responsive HTML email body for K. Chinnadurai & Co. Topic: ${redactSensitiveText(prompt)}`,
        config: { temperature: 0.65, maxOutputTokens: 550 },
      });
      return NextResponse.json({
        ok: true,
        text: (res.text || "").trim(),
        engine: `Google Gemini (${aiCtx.gemini.defaultModel})`,
      });
    }

    return NextResponse.json({
      ok: true,
      text:
        body.mode === "social_copy"
          ? `Vanakkam! Pure Kanchipuram Zari crafted for every family celebration at K. Chinnadurai & Co.\nHook: "3 reasons brides pick handloom pure silk over synthetic shine..."\nHashtags: #KChinnadurai #KanchipuramSilk #TamilHeritage #HandloomSilk #KCWorkspace`
          : `Vanakkam {{first_name}}, discover new arrivals from K. Chinnadurai & Co. woven with pure heritage artistry.`,
      engine: "Structured Template Draft (Connect Gemini in AI Engine for live copy generation)",
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "AI Architect failed",
      500
    );
  }
}
