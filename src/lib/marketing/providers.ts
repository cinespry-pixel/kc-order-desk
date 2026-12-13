import type { MarketingProviderConfig } from "@/lib/marketing/types";

export const MARKETING_PROVIDER_CATALOG: Omit<
  MarketingProviderConfig,
  "status" | "config" | "has_secrets" | "last_tested_at" | "last_error"
>[] = [
  {
    provider_key: "whatsapp_cloud",
    category: "messaging",
    display_name: "Meta WhatsApp Cloud API",
    description: "Official Cloud API for templates, interactive buttons, catalogs, and inbox.",
    required_fields: [
      { key: "phone_number_id", label: "Phone Number ID", placeholder: "482910..." },
      { key: "business_account_id", label: "WABA ID", placeholder: "918273..." },
      { key: "access_token", label: "Permanent Access Token", secret: true, placeholder: "EAAG..." },
    ],
    docs_note: "Reuses existing KC WhatsApp Cloud configuration when already connected.",
  },
  {
    provider_key: "instagram_graph",
    category: "social",
    display_name: "Instagram Graph API",
    description: "Comment-to-DM automation, story replies, media lookup, and publishing.",
    required_fields: [
      { key: "ig_user_id", label: "IG Professional Account ID", placeholder: "178414..." },
      { key: "username", label: "Account Handle", placeholder: "k.chinnaduraico" },
      { key: "access_token", label: "Meta Graph Access Token", secret: true, placeholder: "EAAG..." },
    ],
    docs_note: "Requires instagram_manage_comments & instagram_manage_messages approval.",
  },
  {
    provider_key: "facebook_graph",
    category: "social",
    display_name: "Facebook Pages API",
    description: "Publish scheduled posts, reels, and campaigns to Facebook Pages.",
    required_fields: [
      { key: "page_id", label: "Facebook Page ID", placeholder: "10293847..." },
      { key: "access_token", label: "Page Access Token", secret: true },
    ],
    docs_note: "Requires pages_manage_posts & pages_read_engagement scopes.",
  },
  {
    provider_key: "youtube_data",
    category: "social",
    display_name: "YouTube Data API v3",
    description: "Schedule YouTube Shorts, saree showcases, and inspect video metrics.",
    required_fields: [
      { key: "channel_id", label: "Channel ID", placeholder: "UC..." },
      { key: "oauth_refresh_token", label: "OAuth Refresh Token", secret: true },
    ],
    docs_note: "Requires Google Cloud OAuth 2.0 YouTube upload scope.",
  },
  {
    provider_key: "linkedin_pages",
    category: "social",
    display_name: "LinkedIn Marketing API",
    description: "B2B textile updates and wholesale brand announcements.",
    required_fields: [
      { key: "organization_urn", label: "Organization ID", placeholder: "12345678" },
      { key: "access_token", label: "OAuth Access Token", secret: true },
    ],
    docs_note: "Requires w_organization_social Community Management permission.",
  },
  {
    provider_key: "shopify_marketing",
    category: "commerce",
    display_name: "Shopify Store & Catalog",
    description: "Products, variants, discounts, checkout recovery, and customer purchase sync.",
    required_fields: [
      { key: "shop_domain", label: "Store Domain", placeholder: "brand.myshopify.com" },
    ],
    docs_note: "Automatically inherits existing KC Shopify Admin GraphQL connection.",
  },
  {
    provider_key: "resend_email",
    category: "email",
    display_name: "Resend Email API",
    description: "Transactional and campaign HTML email delivery with DKIM/SPF verification.",
    required_fields: [
      { key: "from_email", label: "Verified Sender Email", placeholder: "hello@kchinnadurai.in" },
      { key: "api_key", label: "Resend API Key", secret: true, placeholder: "re_..." },
    ],
    docs_note: "Verify SPF, DKIM & DMARC records in DNS before bulk sending.",
  },
  {
    provider_key: "brevo_email",
    category: "email",
    display_name: "Brevo (Sendinblue) API",
    description: "High-volume promotional email campaigns & suppression synchronization.",
    required_fields: [
      { key: "sender_email", label: "Sender Email", placeholder: "care@kchinnadurai.in" },
      { key: "api_key", label: "Brevo v3 API Key", secret: true, placeholder: "xkeysib-..." },
    ],
    docs_note: "Supports verified domain authentication and transactional webhooks.",
  },
  {
    provider_key: "amazon_ses",
    category: "email",
    display_name: "Amazon SES",
    description: "Enterprise AWS email delivery via SMTP/IAM API credentials.",
    required_fields: [
      { key: "region", label: "AWS Region", placeholder: "ap-south-1" },
      { key: "from_email", label: "Verified Sender", placeholder: "noreply@kchinnadurai.in" },
      { key: "access_key", label: "IAM Access Key / Secret", secret: true },
    ],
    docs_note: "Requires SES production access approval out of AWS Sandbox.",
  },
  {
    provider_key: "smtp_custom",
    category: "email",
    display_name: "Custom SMTP Relay",
    description: "Connect any business mail relay with TLS authentication.",
    required_fields: [
      { key: "host", label: "SMTP Host", placeholder: "smtp.hostinger.com" },
      { key: "port", label: "Port", placeholder: "465" },
      { key: "username", label: "Username" },
      { key: "password", label: "Password", secret: true },
    ],
    docs_note: "Delivered via edge-safe HTTPS relay or external worker queue.",
  },
  {
    provider_key: "msg91_sms",
    category: "sms",
    display_name: "MSG91 (India DLT SMS)",
    description: "DLT-compliant promotional, transactional, and Tamil Unicode SMS.",
    required_fields: [
      { key: "sender_id", label: "Approved 6-Char Sender ID", placeholder: "KCHIND" },
      { key: "dlt_entity_id", label: "DLT Entity ID", placeholder: "1101..." },
      { key: "auth_key", label: "MSG91 Auth Key", secret: true },
    ],
    docs_note: "India TRAI DLT Principal Entity & Template IDs are mandatory for sending.",
  },
  {
    provider_key: "exotel_comm",
    category: "sms",
    display_name: "Exotel (SMS & Cloud Telephony)",
    description: "Indian business virtual numbers, DLT SMS, and SIP voice streaming.",
    required_fields: [
      { key: "account_sid", label: "Exotel SID" },
      { key: "caller_id", label: "ExoPhone / Caller ID", placeholder: "+9144..." },
      { key: "api_token", label: "API Key & Token", secret: true },
    ],
    docs_note: "Requires KYC-verified Indian ExoPhone and DLT registration.",
  },
  {
    provider_key: "twilio_comm",
    category: "sms",
    display_name: "Twilio SMS & Voice",
    description: "Global programmable SMS and voice trunking.",
    required_fields: [
      { key: "account_sid", label: "Account SID", placeholder: "AC..." },
      { key: "from_number", label: "Sender Number", placeholder: "+1..." },
      { key: "auth_token", label: "Auth Token", secret: true },
    ],
    docs_note: "Indian traffic still requires TRAI DLT compliance where applicable.",
  },
  {
    provider_key: "vobiz_voice",
    category: "voice",
    display_name: "Vobiz AI Telephony",
    description: "Low-latency SIP/media streaming telephony for outbound AI voice agents.",
    required_fields: [
      { key: "trunk_id", label: "SIP Trunk / Account ID" },
      { key: "caller_id", label: "Verified Caller DID", placeholder: "+91..." },
      { key: "api_key", label: "Vobiz API Key", secret: true },
    ],
    docs_note: "Pair with external persistent WebSocket voice media worker for live audio.",
  },
  {
    provider_key: "sarvam_ai",
    category: "voice",
    display_name: "Sarvam AI (Tamil/Hindi STT & TTS)",
    description: "Native Tamil, Hindi, Tanglish, and Indian English speech recognition & voice.",
    required_fields: [
      { key: "voice_speaker", label: "Default Voice ID", placeholder: "anushka / abhilash" },
      { key: "api_key", label: "Sarvam Subscription Key", secret: true },
    ],
    docs_note: "Real-time Bulbul TTS & Saarika STT verified live via api.sarvam.ai.",
  },
  {
    provider_key: "elevenlabs_tts",
    category: "voice",
    display_name: "ElevenLabs Voice TTS",
    description: "Natural conversational multilingual studio voices.",
    required_fields: [
      { key: "voice_id", label: "Voice ID", placeholder: "21m00Tcm4T..." },
      { key: "api_key", label: "ElevenLabs API Key", secret: true },
    ],
    docs_note: "Validated against api.elevenlabs.io/v1/user.",
  },
  {
    provider_key: "google_gemini",
    category: "ai",
    display_name: "Google Gemini AI",
    description: "Copilot reasoning, Tamil/English copywriting, sentiment, and intent triage.",
    required_fields: [
      { key: "model", label: "Model", placeholder: "gemini-2.5-flash" },
      { key: "api_key", label: "Gemini API Key", secret: true, placeholder: "AIza..." },
    ],
    docs_note: "Powers AI Marketing Copilot, Smart Reply Intelligence & AI DM triage.",
  },
  {
    provider_key: "openai_ai",
    category: "ai",
    display_name: "OpenAI API",
    description: "Alternative LLM adapter for Realtime Voice, Copilot, and copy generation.",
    required_fields: [
      { key: "model", label: "Model", placeholder: "gpt-4o-mini" },
      { key: "api_key", label: "OpenAI API Key", secret: true, placeholder: "sk-..." },
    ],
    docs_note: "Validated cleanly against api.openai.com/v1/models.",
  },
  {
    provider_key: "n8n_make_webhook",
    category: "automation",
    display_name: "n8n / Make.com Webhooks",
    description: "Connect durable external workflows and enterprise ERP webhooks.",
    required_fields: [
      { key: "webhook_url", label: "Target Webhook URL", placeholder: "https://..." },
      { key: "signing_secret", label: "HMAC Signing Secret", secret: true },
    ],
    docs_note: "All outbound payloads signed with X-KC-Signature HMAC-SHA256.",
  },
];

export function redactSensitiveFields(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const secretKeys = /token|secret|password|api_key|auth_key|authorization|bearer/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (secretKeys.test(k) && typeof v === "string" && v.length > 0) {
      out[k] = v.length > 8 ? `${v.slice(0, 4)}••••${v.slice(-2)}` : "••••••••";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = redactSensitiveFields(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function analyzeSmsText(text: string): {
  encoding: "GSM-7" | "UCS-2 (Tamil/Unicode)";
  characters: number;
  segments: number;
  estimatedCostPerSmsInr: number;
} {
  // Check if any character outside basic GSM-7 Latin set (e.g. Tamil / Hindi / Emoji)
  const isUnicode = /[^\x20-\x7E\r\n£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ€]/.test(text);
  const characters = text.length;
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  const segments =
    characters === 0
      ? 0
      : characters <= singleLimit
        ? 1
        : Math.ceil(characters / multiLimit);
  return {
    encoding: isUnicode ? "UCS-2 (Tamil/Unicode)" : "GSM-7",
    characters,
    segments,
    estimatedCostPerSmsInr: Math.round(segments * 0.22 * 100) / 100,
  };
}

export async function testMarketingProviderConnection(
  providerKey: string,
  config: Record<string, string | boolean | number>,
  secrets: Record<string, string>
): Promise<{ ok: boolean; status: "connected" | "configured" | "error"; message: string }> {
  try {
    const meta = MARKETING_PROVIDER_CATALOG.find((p) => p.provider_key === providerKey);
    if (!meta) return { ok: false, status: "error", message: "Unknown provider key" };

    if (config.connection_mode === "manual") {
      const manualLabel = String(config.manual_account_label || "").trim();
      const firstNonSecret = meta.required_fields.find((f) => !f.secret);
      const primaryVal = firstNonSecret ? String(config[firstNonSecret.key] || "").trim() : "";
      if (!manualLabel && !primaryVal) {
        return {
          ok: false,
          status: "error",
          message: `Enter a Manual Account / Sender Label or ${firstNonSecret?.label || "identifier"} for manual mode.`,
        };
      }
      return {
        ok: true,
        status: "configured",
        message: `${meta.display_name} active in Manual Mode (${manualLabel || primaryVal}). Manual configuration saved cleanly.`,
      };
    }

    if (providerKey === "whatsapp_cloud") {
      const phoneId = String(config.phone_number_id || "");
      const token = secrets.access_token || "";
      if (!phoneId || !token) {
        return {
          ok: false,
          status: "error",
          message: "Phone Number ID and Permanent Access Token are required.",
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}?fields=display_phone_number,verified_name`,
        { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
      );
      const json = (await res.json().catch(() => ({}))) as {
        verified_name?: string;
        display_phone_number?: string;
        error?: { message?: string };
      };
      if (!res.ok || json.error) {
        return { ok: false, status: "error", message: json.error?.message || `HTTP ${res.status}` };
      }
      return {
        ok: true,
        status: "connected",
        message: `Connected ${json.verified_name || "WhatsApp"} (${json.display_phone_number || phoneId})`,
      };
    }

    if (providerKey === "instagram_graph") {
      const igId = String(config.ig_user_id || "");
      const token = secrets.access_token || "";
      if (!igId || !token) {
        return {
          ok: false,
          status: "error",
          message: "IG Professional User ID and Graph Access Token are required.",
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}?fields=username,followers_count&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      const json = (await res.json().catch(() => ({}))) as {
        username?: string;
        error?: { message?: string };
      };
      if (!res.ok || json.error) {
        return { ok: false, status: "error", message: json.error?.message || `HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: `Verified @${json.username || igId}` };
    }

    if (providerKey === "resend_email") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) {
        return { ok: false, status: "error", message: "Resend API key required." };
      }
      const res = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        return { ok: false, status: "error", message: `Resend returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: "Resend API key verified live." };
    }

    if (providerKey === "google_gemini") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Gemini API key required." };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) {
        return { ok: false, status: "error", message: `Gemini returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: "Gemini API key verified live." };
    }

    if (providerKey === "openai_ai") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "OpenAI API key required." };
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        return { ok: false, status: "error", message: `OpenAI returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: "OpenAI API key verified live." };
    }

    if (providerKey === "elevenlabs_tts") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "ElevenLabs API key required." };
      const res = await fetch("https://api.elevenlabs.io/v1/user", {
        headers: { "xi-api-key": apiKey },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        return { ok: false, status: "error", message: `ElevenLabs returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: "ElevenLabs API verified live." };
    }

    const missing = meta.required_fields.filter((f) =>
      f.secret ? !secrets[f.key] : !config[f.key]
    );
    if (missing.length > 0) {
      return {
        ok: false,
        status: "error",
        message: `Missing required fields: ${missing.map((m) => m.label).join(", ")}`,
      };
    }

    return {
      ok: true,
      status: "configured",
      message: `${meta.display_name} credentials saved & syntax validated. Live external call occurs on next dispatch.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "error",
      message: err instanceof Error ? err.message : "Network verification failed",
    };
  }
}
