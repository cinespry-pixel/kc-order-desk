import type {
  MarketingCampaign,
  MarketingContact,
  MarketingConversation,
  MarketingOverviewMetrics,
} from "@/lib/marketing/types";

export interface CopilotResponse {
  answer: string;
  usedTools: string[];
  suggestedDraft?: {
    kind: "campaign" | "social_calendar";
    title: string;
    channel: "whatsapp" | "email" | "sms";
    language: "en" | "ta";
    body: string;
    subject?: string;
    segmentSlug?: string;
    requiresApproval: true;
  };
}

export function runMarketingCopilotPrompt(params: {
  prompt: string;
  contacts: MarketingContact[];
  conversations: MarketingConversation[];
  campaigns: MarketingCampaign[];
  overview: MarketingOverviewMetrics;
}): CopilotResponse {
  const q = params.prompt.trim().toLowerCase();
  const usedTools: string[] = [];

  if (q.includes("unanswered") || q.includes("pending") || q.includes("reply")) {
    usedTools.push("query_unanswered_conversations");
    const pending = params.conversations.filter(
      (c) => c.status === "open" || c.status === "pending"
    );
    const lines = pending
      .slice(0, 6)
      .map(
        (c) =>
          `• [${c.channel.toUpperCase()}] ${c.contact?.full_name || "Customer"} — "${c.last_message_preview || "Open inquiry"}"`
      );
    return {
      usedTools,
      answer:
        pending.length === 0
          ? "There are currently 0 unanswered customer conversations across WhatsApp, Instagram, Email, and SMS."
          : `Found ${pending.length} open/pending conversations needing reply:\n${lines.join("\n")}\n\nOpen Unified Inbox to reply or assign agents.`,
    };
  }

  if (q.includes("failed") || q.includes("why") || q.includes("error")) {
    usedTools.push("inspect_campaign_failures", "check_api_logs");
    const failedCampaigns = params.campaigns.filter(
      (c) => c.failed_count > 0 || c.status === "failed"
    );
    if (failedCampaigns.length === 0) {
      return {
        usedTools,
        answer:
          "No failed campaigns are currently recorded. All campaign errors, webhook failures, and missing provider credentials are logged transparently inside Activity & API Logs.",
      };
    }
    return {
      usedTools,
      answer: failedCampaigns
        .map(
          (c) =>
            `• Campaign "${c.name}" (${c.channel}): ${c.failed_count} failed / status "${c.status}". Check Integration Doctor and template/DLT configuration before relaunching.`
        )
        .join("\n"),
    };
  }

  if (
    q.includes("pongal") ||
    q.includes("diwali") ||
    q.includes("aadi") ||
    q.includes("onam") ||
    q.includes("tamil") ||
    q.includes("saree") ||
    q.includes("campaign") ||
    q.includes("draft")
  ) {
    usedTools.push("draft_festival_campaign", "compute_target_eligibility");
    const isTamil = q.includes("tamil") || q.includes("pongal");
    const festival = q.includes("diwali")
      ? "Diwali"
      : q.includes("aadi")
        ? "Aadi Sale"
        : q.includes("onam")
          ? "Onam"
          : "Pongal";
    const repeatCount = params.contacts.filter((c) => c.total_orders >= 2 && c.whatsapp_opt_in).length;

    const body = isTamil
      ? `வணக்கம் {{name}}! K. Chinnadurai & Co. சார்பாக இனிய ${festival} நல்வாழ்த்துக்கள்! எங்கள் புதிய பட்டு & கைத்தறி சேலை தொகுப்பைப் பாருங்கள் — உங்கள் குடும்பத் தேர்வுகளுக்கு சிறப்பு சலுகைகள் காத்திருக்கின்றன.`
      : `Vanakkam {{name}}! Celebrate ${festival} with K. Chinnadurai & Co.'s new festive handloom sarees & traditional brassware collections. Shop now with insured pan-India dispatch.`;

    return {
      usedTools,
      answer: `Prepared a ${festival} campaign draft tailored for ${repeatCount} WhatsApp-opted-in repeat customers (requires Team Lead / Manager approval before live sending — click "Save Draft (Requires Approval)" below).`,
      suggestedDraft: {
        kind: "campaign",
        title: `${festival} Festive Heritage Showcase`,
        channel: "whatsapp",
        language: isTamil ? "ta" : "en",
        body,
        segmentSlug: "repeat-customers",
        requiresApproval: true,
      },
    };
  }

  if (q.includes("family") || q.includes("combo") || q.includes("repeat") || q.includes("vip")) {
    usedTools.push("segment_crm_contacts");
    const repeatOrCombo = params.contacts.filter((c) => {
      if (q.includes("family") || q.includes("combo")) {
        return c.tags.some((t) => /family|combo/i.test(t));
      }
      if (q.includes("vip")) return c.lifecycle_stage === "vip" || c.total_spent >= 10000;
      return c.total_orders >= 2 || c.lifecycle_stage === "repeat";
    });
    return {
      usedTools,
      answer: `Matched ${repeatOrCombo.length} CRM contacts from your synced Shopify audience (${params.contacts.length} total contacts in CDP).${
        repeatOrCombo.length > 0
          ? `\nTop matches:\n${repeatOrCombo
              .slice(0, 5)
              .map(
                (c) =>
                  `• ${c.full_name} — ${c.total_orders} orders · ₹${c.total_spent.toLocaleString("en-IN")}`
              )
              .join("\n")}`
          : " Sync Shopify orders inside Audience & CRM to populate full buyer history."
      }`,
    };
  }

  usedTools.push("read_marketing_overview");
  return {
    usedTools,
    answer: `KC Marketing Overview Snapshot:\n• Contacts in CDP: ${params.overview.total_contacts}\n• Active Campaigns: ${params.overview.active_campaigns}\n• Open Conversations: ${params.overview.pending_customer_replies} / ${params.overview.total_conversations}\n• Connected Providers: ${params.overview.connected_providers} of ${params.overview.total_providers}\n\nTry asking:\n- "Create a Pongal campaign for repeat customers"\n- "Draft a Tamil WhatsApp campaign for new sarees"\n- "Find customers who purchased family combos"\n- "Show all unanswered customer messages"\n- "Explain why campaigns failed"`,
  };
}
