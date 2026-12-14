import type {
  ChannelFeatureCapability,
  MarketingProviderConfig,
} from "@/lib/marketing/types";

export function buildMarketingCapabilityMatrix(
  providers: MarketingProviderConfig[]
): ChannelFeatureCapability[] {
  const byKey = new Map(providers.map((p) => [p.provider_key, p]));
  const isConn = (k: string) => byKey.get(k)?.status === "connected";

  const waConn = isConn("whatsapp_cloud");
  const igConn = isConn("instagram_graph");
  const fbConn = isConn("facebook_pages");
  const ytConn = isConn("youtube_data");
  const liConn = isConn("linkedin_marketing");
  const emailConn =
    isConn("resend") || isConn("brevo") || isConn("amazon_ses") || isConn("smtp_custom");
  const smsConn = isConn("msg91") || isConn("exotel_sms");
  const voiceConn = isConn("exotel_voice") || isConn("vobiz_voice") || isConn("sarvam_ai");
  const shopifyConn = isConn("shopify_marketing");

  return [
    {
      id: "wa-cloud-api",
      channel: "whatsapp",
      feature: "Official Meta WhatsApp Cloud API Messaging & Webhooks",
      state: waConn ? "verified" : "awaiting_credentials",
      note: waConn
        ? "Verified live Cloud API credential & phone number active."
        : "Configure Phone Number ID & Meta Permanent Token in Integrations.",
    },
    {
      id: "wa-templates",
      channel: "whatsapp",
      feature: "WhatsApp Utility / Marketing Templates & Meta Approval",
      state: waConn ? "awaiting_approval" : "awaiting_credentials",
      note: "Templates must pass Meta Business approval before outbound sends outside 24h window.",
    },
    {
      id: "wa-ai-bot",
      channel: "whatsapp",
      feature: "Customer-Safe Gemini AI Concierge (Tamil / Tanglish / English / Hindi)",
      state: "verified",
      note: "Uses KC Gemini Engine scoped strictly to public company knowledge & Shopify catalog.",
    },
    {
      id: "wa-shopify",
      channel: "whatsapp",
      feature: "Shopify Checkout Recovery & Verified Order Lookup",
      state: shopifyConn ? "verified" : "awaiting_credentials",
      note: shopifyConn
        ? "Linked directly to synced KC Shopify orders & catalog."
        : "Connect Shopify Store credentials to retrieve live catalog & tracking.",
    },
    {
      id: "ig-comment-dm",
      channel: "instagram",
      feature: "Comment-to-DM & Reel Keyword Automation (Official Graph API)",
      state: igConn ? "awaiting_approval" : "awaiting_credentials",
      note: "Requires Instagram Professional account + Meta App Review (`instagram_manage_comments`, `instagram_manage_messages`).",
    },
    {
      id: "ig-follow-gate",
      channel: "instagram",
      feature: "Follow-to-DM / Automated Cold Outreach",
      state: "unsupported",
      note: "Prohibited by Meta Instagram Graph API platform policies — never simulated.",
    },
    {
      id: "social-ig-fb-yt-li",
      channel: "social",
      feature: "Direct API Publishing (Instagram / Facebook / YouTube / LinkedIn)",
      state: igConn || fbConn || ytConn || liConn ? "awaiting_approval" : "awaiting_credentials",
      note: "Formats unsupported by official APIs automatically provide a manual publishing checklist.",
    },
    {
      id: "email-dispatch",
      channel: "email",
      feature: "Transactional & Campaign Dispatch (Resend / Brevo / SES / SMTP)",
      state: emailConn ? "verified" : "awaiting_credentials",
      note: "Requires verified sending domain SPF, DKIM, and DMARC records.",
    },
    {
      id: "sms-dlt",
      channel: "sms",
      feature: "India DLT-Compliant Unicode / Tamil SMS (MSG91 / Exotel)",
      state: smsConn ? "awaiting_approval" : "awaiting_credentials",
      note: "Enforces registered Sender ID, DLT Template ID, and TRAI opt-out suppression.",
    },
    {
      id: "voice-realtime",
      channel: "voice",
      feature: "Real-Time Bi-Directional AI Voice Streaming (Sarvam / Exotel / Vobiz)",
      state: voiceConn ? "requires_infrastructure" : "requires_infrastructure",
      note: "Long-lived telephony audio WebSockets require dedicated Node/LiveKit voice worker beyond Vercel serverless requests.",
    },
  ];
}
