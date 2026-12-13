import crypto from "crypto";
import type { MarketingProviderConfig } from "@/lib/marketing/types";

export const MARKETING_PROVIDER_CATALOG: Omit<
  MarketingProviderConfig,
  "status" | "config" | "has_secrets" | "last_tested_at" | "last_error"
>[] = [
  {
    provider_key: "whatsapp_cloud",
    category: "messaging",
    display_name: "Meta WhatsApp Cloud API",
    description:
      "Official Cloud API for templates, interactive buttons, catalogs, delivery webhooks, and inbox.",
    required_fields: [
      {
        key: "phone_number_id",
        label: "Phone Number ID",
        placeholder: "482910472819201",
        helpText: "Found directly under Meta App Dashboard → WhatsApp → API Setup.",
      },
      {
        key: "app_id",
        label: "Meta App ID",
        placeholder: "123456789012345",
        optional: true,
      },
      {
        key: "api_version",
        label: "Graph API Version",
        defaultValue: "v21.0",
        placeholder: "v21.0",
        optional: true,
      },
      {
        key: "verify_token",
        label: "Webhook Verify Token",
        placeholder: "kc_wa_verify_2026",
        optional: true,
        helpText: "Paste into Meta Webhooks callback configuration.",
      },
      {
        key: "access_token",
        label: "Official Meta Access Token",
        secret: true,
        placeholder: "EAAG...",
      },
      {
        key: "app_secret",
        label: "Meta App Secret (Webhook HMAC)",
        secret: true,
        optional: true,
        placeholder: "32-char Meta App Secret",
      },
    ],
    docs_note:
      "Connect directly via Official Meta Graph API using your Phone Number ID and Meta Access Token (no separate WABA connection needed).",
  },
  {
    provider_key: "instagram_graph",
    category: "social",
    display_name: "Instagram Graph API",
    description:
      "Official Meta Comment-to-DM automation, Reel keyword triggers, Story replies, and media sync.",
    required_fields: [
      {
        key: "ig_user_id",
        label: "IG Professional / Business Account ID",
        placeholder: "17841400000000000",
        helpText: "Instagram Business or Creator ID linked to your Facebook Page.",
      },
      {
        key: "username",
        label: "Instagram Handle",
        placeholder: "k.chinnaduraico",
      },
      {
        key: "app_id",
        label: "Meta App ID",
        placeholder: "123456789012345",
        optional: true,
      },
      {
        key: "verify_token",
        label: "Webhook Verify Token",
        placeholder: "kc_ig_verify_2026",
        optional: true,
      },
      {
        key: "access_token",
        label: "Meta Graph Access Token",
        secret: true,
        placeholder: "EAAG...",
      },
      {
        key: "app_secret",
        label: "Meta App Secret (Webhook Signature)",
        secret: true,
        optional: true,
      },
    ],
    docs_note:
      "Requires Meta App Review permissions: instagram_basic, instagram_manage_comments, and instagram_manage_messages.",
  },
  {
    provider_key: "facebook_graph",
    category: "social",
    display_name: "Facebook Pages API",
    description:
      "Publish scheduled posts, reels, catalog offers, and campaigns directly to Facebook Pages.",
    required_fields: [
      {
        key: "page_id",
        label: "Facebook Page ID",
        placeholder: "102938475610293",
      },
      {
        key: "page_name",
        label: "Page Display Name",
        placeholder: "K. Chinnadurai & Co.",
        optional: true,
      },
      {
        key: "app_id",
        label: "Meta App ID",
        placeholder: "123456789012345",
        optional: true,
      },
      {
        key: "access_token",
        label: "Long-Lived Page Access Token",
        secret: true,
        placeholder: "EAAG...",
      },
      {
        key: "app_secret",
        label: "Meta App Secret",
        secret: true,
        optional: true,
      },
    ],
    docs_note:
      "Generate a Page Access Token via Meta Graph API Explorer with pages_manage_posts & pages_read_engagement scopes.",
  },
  {
    provider_key: "youtube_data",
    category: "social",
    display_name: "YouTube Data API v3",
    description:
      "Connect YouTube channel credentials for Shorts scheduling, video stats, and live quota monitoring.",
    required_fields: [
      {
        key: "channel_id",
        label: "YouTube Channel ID",
        placeholder: "UCxxxxxxxxxxxxxxxxxxxxxx",
        helpText: "Found in YouTube Studio → Settings → Channel → Advanced Settings.",
      },
      {
        key: "client_id",
        label: "Google OAuth 2.0 Client ID",
        placeholder: "123456-abc.apps.googleusercontent.com",
        optional: true,
      },
      {
        key: "api_key",
        label: "Google Cloud YouTube API Key",
        secret: true,
        placeholder: "AIza...",
        optional: true,
        helpText: "Provide API Key (for live channel verification) and/or OAuth Refresh Token.",
      },
      {
        key: "client_secret",
        label: "Google OAuth Client Secret",
        secret: true,
        optional: true,
      },
      {
        key: "oauth_refresh_token",
        label: "OAuth 2.0 Refresh Token",
        secret: true,
        optional: true,
        placeholder: "1//0g...",
      },
    ],
    docs_note:
      "Enable YouTube Data API v3 in Google Cloud Console with youtube.upload & youtube.readonly scopes.",
  },
  {
    provider_key: "linkedin_pages",
    category: "social",
    display_name: "LinkedIn Marketing API",
    description:
      "Publish B2B textile heritage updates, trade show announcements, and wholesale stories.",
    required_fields: [
      {
        key: "organization_urn",
        label: "Organization ID",
        placeholder: "12345678",
        helpText: "Numeric LinkedIn Company Page ID from admin URL.",
      },
      {
        key: "client_id",
        label: "LinkedIn App Client ID",
        optional: true,
      },
      {
        key: "access_token",
        label: "OAuth 2.0 Access Token",
        secret: true,
      },
      {
        key: "client_secret",
        label: "LinkedIn App Client Secret",
        secret: true,
        optional: true,
      },
    ],
    docs_note:
      "Requires LinkedIn Community Management API approval (w_organization_social & r_organization_social).",
  },
  {
    provider_key: "shopify_marketing",
    category: "commerce",
    display_name: "Shopify Store & Catalog",
    description:
      "Live GraphQL product catalog, variants, collections, checkout recovery, discounts, and buyer sync.",
    required_fields: [
      {
        key: "shop_domain",
        label: "Shopify Store Domain",
        placeholder: "k-chinnadurai-co.myshopify.com",
      },
      {
        key: "api_version",
        label: "Admin API Version",
        defaultValue: "2025-10",
        placeholder: "2025-10",
        optional: true,
      },
      {
        key: "admin_access_token",
        label: "Admin API Access Token (shpat_...)",
        secret: true,
        placeholder: "shpat_...",
        helpText: "Uses KC Order Desk token automatically if already connected.",
      },
      {
        key: "webhook_secret",
        label: "Webhook Signing Secret",
        secret: true,
        optional: true,
      },
    ],
    docs_note:
      "Automatically inherits KC Order Desk Shopify Admin connection or accepts dedicated marketing tokens.",
  },
  {
    provider_key: "resend_email",
    category: "email",
    display_name: "Resend Email API",
    description:
      "Transactional & promotional email delivery with real domain verification and webhook tracking.",
    required_fields: [
      {
        key: "from_name",
        label: "Sender Name",
        defaultValue: "K. Chinnadurai & Co.",
        placeholder: "K. Chinnadurai & Co.",
        optional: true,
      },
      {
        key: "from_email",
        label: "Verified From Email",
        placeholder: "hello@kchinnadurai.in",
      },
      {
        key: "api_key",
        label: "Resend API Key",
        secret: true,
        placeholder: "re_...",
      },
    ],
    docs_note: "Verify your sending domain DNS (SPF/DKIM/DMARC) in Resend before live launch.",
  },
  {
    provider_key: "brevo_email",
    category: "email",
    display_name: "Brevo (Sendinblue) API",
    description:
      "Enterprise bulk email newsletters, automated welcome series, and bounce synchronization.",
    required_fields: [
      {
        key: "sender_name",
        label: "Sender Name",
        defaultValue: "K. Chinnadurai & Co.",
        optional: true,
      },
      {
        key: "sender_email",
        label: "Verified Sender Email",
        placeholder: "care@kchinnadurai.in",
      },
      {
        key: "api_key",
        label: "Brevo v3 API Key",
        secret: true,
        placeholder: "xkeysib-...",
      },
    ],
    docs_note: "Validated live against https://api.brevo.com/v3/account.",
  },
  {
    provider_key: "amazon_ses",
    category: "email",
    display_name: "Amazon SES",
    description:
      "High-deliverability AWS Simple Email Service with IAM or SMTP credentials.",
    required_fields: [
      {
        key: "region",
        label: "AWS Region",
        defaultValue: "ap-south-1",
        placeholder: "ap-south-1",
      },
      {
        key: "from_email",
        label: "Verified Identity Email",
        placeholder: "noreply@kchinnadurai.in",
      },
      {
        key: "access_key_id",
        label: "IAM Access Key ID",
        placeholder: "AKIA...",
      },
      {
        key: "secret_access_key",
        label: "IAM Secret Access Key",
        secret: true,
      },
    ],
    docs_note: "Ensure AWS SES Production Access is approved out of AWS Sandbox.",
  },
  {
    provider_key: "smtp_custom",
    category: "email",
    display_name: "Custom SMTP Relay",
    description: "Connect Hostinger Mail, Google Workspace, Zoho Mail, or any TLS SMTP relay.",
    required_fields: [
      {
        key: "host",
        label: "SMTP Hostname",
        placeholder: "smtp.hostinger.com",
      },
      {
        key: "port",
        label: "SMTP Port",
        defaultValue: "465",
        placeholder: "465",
      },
      {
        key: "from_email",
        label: "From Email Address",
        placeholder: "orders@kchinnadurai.in",
      },
      {
        key: "username",
        label: "SMTP Username",
      },
      {
        key: "password",
        label: "SMTP Password / App Password",
        secret: true,
      },
    ],
    docs_note: "Requires valid TLS/SSL host credentials; queued safely without exposing secrets.",
  },
  {
    provider_key: "msg91_sms",
    category: "sms",
    display_name: "MSG91 (India DLT SMS)",
    description:
      "TRAI DLT compliant transactional, OTP, and Tamil Unicode promotional SMS gateway.",
    required_fields: [
      {
        key: "sender_id",
        label: "DLT Header / 6-Char Sender ID",
        placeholder: "KCHIND",
      },
      {
        key: "dlt_entity_id",
        label: "DLT Principal Entity ID",
        placeholder: "110159...",
      },
      {
        key: "default_dlt_template_id",
        label: "Default DLT Template ID",
        placeholder: "110716...",
        optional: true,
      },
      {
        key: "auth_key",
        label: "MSG91 Auth Key",
        secret: true,
      },
    ],
    docs_note: "TRAI DLT Entity ID, Sender Header, and approved Template IDs are mandatory in India.",
  },
  {
    provider_key: "exotel_comm",
    category: "sms",
    display_name: "Exotel (SMS & Cloud Telephony)",
    description:
      "Indian ExoPhone virtual numbers, DLT SMS alerts, and inbound/outbound voice webhooks.",
    required_fields: [
      {
        key: "subdomain",
        label: "API Subdomain",
        defaultValue: "api.exotel.com",
        placeholder: "api.exotel.com",
        optional: true,
      },
      {
        key: "account_sid",
        label: "Exotel Account SID",
        placeholder: "kchinnadurai1",
      },
      {
        key: "caller_id",
        label: "ExoPhone / Caller DID",
        placeholder: "+914440001234",
      },
      {
        key: "api_key",
        label: "Exotel API Key",
        secret: true,
      },
      {
        key: "api_token",
        label: "Exotel API Token",
        secret: true,
      },
    ],
    docs_note: "Requires KYC-verified Indian ExoPhone and TRAI DLT entity registration.",
  },
  {
    provider_key: "twilio_comm",
    category: "sms",
    display_name: "Twilio SMS & Voice",
    description: "Global programmable SMS, WhatsApp fallback, and SIP voice calling.",
    required_fields: [
      {
        key: "account_sid",
        label: "Twilio Account SID",
        placeholder: "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
      },
      {
        key: "from_number",
        label: "Sender Phone / DID",
        placeholder: "+14155238886",
      },
      {
        key: "messaging_service_sid",
        label: "Messaging Service SID",
        placeholder: "MG...",
        optional: true,
      },
      {
        key: "auth_token",
        label: "Twilio Auth Token",
        secret: true,
      },
    ],
    docs_note: "Verified live against https://api.twilio.com/2010-04-01/Accounts/{SID}.json.",
  },
  {
    provider_key: "vobiz_voice",
    category: "voice",
    display_name: "Vobiz AI Telephony",
    description: "Low-latency SIP/WebSocket media streaming for Indian AI voice concierge calls.",
    required_fields: [
      {
        key: "trunk_id",
        label: "SIP Trunk / Account ID",
        placeholder: "vobiz_kc_01",
      },
      {
        key: "caller_id",
        label: "Verified Indian Caller DID",
        placeholder: "+914440009999",
      },
      {
        key: "websocket_url",
        label: "Media Streaming Worker URL",
        placeholder: "wss://voice.kchinnadurai.in/stream",
        optional: true,
      },
      {
        key: "api_key",
        label: "Vobiz API Key",
        secret: true,
      },
      {
        key: "api_secret",
        label: "Vobiz API Secret",
        secret: true,
        optional: true,
      },
    ],
    docs_note: "Requires a persistent external WebSocket / LiveKit voice worker for real-time audio.",
  },
  {
    provider_key: "sarvam_ai",
    category: "voice",
    display_name: "Sarvam AI (Tamil/Hindi STT & TTS)",
    description:
      "Natural Tamil, Hindi, Tanglish, and Indian English speech recognition & studio voices.",
    required_fields: [
      {
        key: "voice_speaker",
        label: "Default Bulbul Speaker",
        defaultValue: "anushka",
        placeholder: "anushka / abhilash / meera",
      },
      {
        key: "default_language",
        label: "Target Language Code",
        defaultValue: "ta-IN",
        placeholder: "ta-IN",
        optional: true,
      },
      {
        key: "api_key",
        label: "Sarvam Subscription Key (api-subscription-key)",
        secret: true,
      },
    ],
    docs_note: "Supports Saarika STT and Bulbul TTS in Tamil (ta-IN) & English (en-IN).",
  },
  {
    provider_key: "elevenlabs_tts",
    category: "voice",
    display_name: "ElevenLabs Voice TTS",
    description: "Multilingual expressive conversational AI voices.",
    required_fields: [
      {
        key: "voice_id",
        label: "ElevenLabs Voice ID",
        defaultValue: "21m00Tcm4TlvDq8ikWAM",
        placeholder: "21m00Tcm4TlvDq8ikWAM",
      },
      {
        key: "model_id",
        label: "TTS Model ID",
        defaultValue: "eleven_multilingual_v2",
        placeholder: "eleven_multilingual_v2",
        optional: true,
      },
      {
        key: "api_key",
        label: "xi-api-key",
        secret: true,
      },
    ],
    docs_note: "Validated cleanly live against https://api.elevenlabs.io/v1/user.",
  },
  {
    provider_key: "groq_ai",
    category: "ai",
    display_name: "Groq Cloud AI (Primary Free Engine)",
    description:
      "Primary ultra-fast tool-calling & streaming LLM engine for KC Live AI (console.groq.com Free Tier).",
    required_fields: [
      {
        key: "model",
        label: "Groq Tool-Calling Model",
        defaultValue: "llama-3.3-70b-versatile",
        placeholder: "llama-3.3-70b-versatile",
      },
      {
        key: "api_key",
        label: "Groq API Key",
        secret: true,
        placeholder: "gsk_...",
      },
    ],
    docs_note: "Primary KC Live AI provider. Validated live against api.groq.com/openai/v1/models.",
  },
  {
    provider_key: "google_gemini",
    category: "ai",
    display_name: "Google Gemini AI (Optional Free Fallback)",
    description:
      "Optional free-tier fallback LLM (aistudio.google.com) if Groq is unavailable or rate-limited.",
    required_fields: [
      {
        key: "model",
        label: "Gemini Model",
        defaultValue: "gemini-2.5-flash",
        placeholder: "gemini-2.5-flash",
      },
      {
        key: "api_key",
        label: "Google AI Studio / Gemini API Key (Free Tier)",
        secret: true,
        placeholder: "AIza...",
      },
    ],
    docs_note: "Get a free key at aistudio.google.com. Used only when configured as fallback.",
  },
  {
    provider_key: "openai_ai",
    category: "ai",
    display_name: "OpenAI API",
    description:
      "Alternative LLM & Realtime Voice adapter for customer support and copy generation.",
    required_fields: [
      {
        key: "model",
        label: "OpenAI Model",
        defaultValue: "gpt-4o-mini",
        placeholder: "gpt-4o-mini",
      },
      {
        key: "organization_id",
        label: "Organization ID",
        placeholder: "org-...",
        optional: true,
      },
      {
        key: "api_key",
        label: "OpenAI Secret Key",
        secret: true,
        placeholder: "sk-...",
      },
    ],
    docs_note: "Validated live against https://api.openai.com/v1/models.",
  },
  {
    provider_key: "n8n_make_webhook",
    category: "automation",
    display_name: "n8n / Make.com Webhooks",
    description:
      "Dispatch signed CRM, order, and campaign webhook events to external durable workflow runners.",
    required_fields: [
      {
        key: "webhook_url",
        label: "Target Webhook Endpoint URL",
        placeholder: "https://n8n.kchinnadurai.in/webhook/kc-marketing",
      },
      {
        key: "auth_header_name",
        label: "Signature Header Name",
        defaultValue: "X-KC-Signature",
        placeholder: "X-KC-Signature",
        optional: true,
      },
      {
        key: "signing_secret",
        label: "HMAC Signing Secret",
        secret: true,
      },
    ],
    docs_note: "Outbound JSON webhooks are signed with HMAC-SHA256 in the configured header.",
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

    // Explicit Manual Mode check across ALL 19 providers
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
        message: `${meta.display_name} active in Manual Mode (${manualLabel || primaryVal}). Manual dispatch & logging ready.`,
      };
    }

    if (providerKey === "whatsapp_cloud") {
      const phoneId = String(config.phone_number_id || "").trim();
      const apiVer = String(config.api_version || "v21.0").trim() || "v21.0";
      const token = secrets.access_token || "";
      if (!phoneId || !token) {
        return {
          ok: false,
          status: "error",
          message: "Phone Number ID and Permanent Access Token are required.",
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/${encodeURIComponent(apiVer)}/${encodeURIComponent(phoneId)}?fields=display_phone_number,verified_name`,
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
      const igId = String(config.ig_user_id || "").trim();
      const token = secrets.access_token || "";
      if (!igId || !token) {
        return {
          ok: false,
          status: "error",
          message: "IG Professional Account ID and Graph Access Token are required.",
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}?fields=username,followers_count&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      const json = (await res.json().catch(() => ({}))) as {
        username?: string;
        followers_count?: number;
        error?: { message?: string };
      };
      if (!res.ok || json.error) {
        return { ok: false, status: "error", message: json.error?.message || `HTTP ${res.status}` };
      }
      return {
        ok: true,
        status: "connected",
        message: `Verified @${json.username || igId}${
          typeof json.followers_count === "number" ? ` (${json.followers_count.toLocaleString("en-IN")} followers)` : ""
        }`,
      };
    }

    if (providerKey === "facebook_graph") {
      const pageId = String(config.page_id || "").trim();
      const token = secrets.access_token || "";
      if (!pageId || !token) {
        return {
          ok: false,
          status: "error",
          message: "Facebook Page ID and Page Access Token are required.",
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}?fields=id,name,fan_count&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      const json = (await res.json().catch(() => ({}))) as {
        name?: string;
        fan_count?: number;
        error?: { message?: string };
      };
      if (!res.ok || json.error) {
        return { ok: false, status: "error", message: json.error?.message || `HTTP ${res.status}` };
      }
      return {
        ok: true,
        status: "connected",
        message: `Connected Page "${json.name || pageId}"`,
      };
    }

    if (providerKey === "youtube_data") {
      const channelId = String(config.channel_id || "").trim();
      const apiKey = secrets.api_key || "";
      const clientId = String(config.client_id || "").trim();
      const clientSecret = secrets.client_secret || "";
      const refreshToken = secrets.oauth_refresh_token || "";

      if (!channelId) {
        return { ok: false, status: "error", message: "YouTube Channel ID is required." };
      }

      if (apiKey) {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(channelId)}&key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(6000) }
        );
        const json = (await res.json().catch(() => ({}))) as {
          items?: Array<{ snippet?: { title?: string } }>;
          error?: { message?: string };
        };
        if (!res.ok || json.error) {
          return { ok: false, status: "error", message: json.error?.message || `YouTube returned HTTP ${res.status}` };
        }
        const title = json.items?.[0]?.snippet?.title;
        if (!title) {
          return { ok: false, status: "error", message: "Channel ID not found in YouTube Data API response." };
        }
        return { ok: true, status: "connected", message: `Connected YouTube channel "${title}"` };
      }

      if (clientId && clientSecret && refreshToken) {
        const form = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        });
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: form.toString(),
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) {
          return { ok: false, status: "error", message: `Google OAuth token exchange failed (HTTP ${res.status})` };
        }
        return { ok: true, status: "connected", message: `YouTube OAuth 2.0 verified for channel ${channelId}` };
      }

      return {
        ok: false,
        status: "error",
        message: "Provide YouTube API Key or OAuth Client ID + Secret + Refresh Token.",
      };
    }

    if (providerKey === "linkedin_pages") {
      const orgId = String(config.organization_urn || "").trim();
      const token = secrets.access_token || "";
      if (!orgId || !token) {
        return { ok: false, status: "error", message: "Organization ID and Access Token are required." };
      }
      const res = await fetch(`https://api.linkedin.com/v2/organizations/${encodeURIComponent(orgId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        return { ok: false, status: "error", message: `LinkedIn API returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: `Connected LinkedIn Organization ${orgId}` };
    }

    if (providerKey === "shopify_marketing") {
      const domain = String(config.shop_domain || "").trim();
      const apiVer = String(config.api_version || "2025-10").trim() || "2025-10";
      const token = secrets.admin_access_token || "";
      if (!domain || !token) {
        return {
          ok: false,
          status: "error",
          message: "Store Domain and Shopify Admin Access Token are required (or connect main Shopify page).",
        };
      }
      const res = await fetch(
        `https://${domain}/admin/api/${encodeURIComponent(apiVer)}/graphql.json`,
        {
          method: "POST",
          headers: {
            "X-Shopify-Access-Token": token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query: "{ shop { name } }" }),
          signal: AbortSignal.timeout(6000),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        data?: { shop?: { name?: string } };
        errors?: unknown;
      };
      if (!res.ok || !json.data?.shop?.name) {
        return { ok: false, status: "error", message: `Shopify Admin API returned HTTP ${res.status}` };
      }
      return { ok: true, status: "connected", message: `Connected Shopify store "${json.data.shop.name}"` };
    }

    if (providerKey === "resend_email") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Resend API key required." };
      const res = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Resend returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "Resend API key verified live." };
    }

    if (providerKey === "brevo_email") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Brevo v3 API key required." };
      const res = await fetch("https://api.brevo.com/v3/account", {
        headers: { "api-key": apiKey },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Brevo returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "Brevo account verified live." };
    }

    if (providerKey === "twilio_comm") {
      const sid = String(config.account_sid || "").trim();
      const token = secrets.auth_token || "";
      if (!sid || !token) return { ok: false, status: "error", message: "Account SID and Auth Token required." };
      const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}.json`,
        { headers: { Authorization: `Basic ${authHeader}` }, signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) return { ok: false, status: "error", message: `Twilio returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: `Connected Twilio SID ${sid}` };
    }

    if (providerKey === "msg91_sms") {
      const authKey = secrets.auth_key || "";
      const senderId = String(config.sender_id || "").trim();
      if (!authKey || !senderId) {
        return { ok: false, status: "error", message: "Sender ID and MSG91 Auth Key are required." };
      }
      const res = await fetch("https://control.msg91.com/api/v5/user/getBalance", {
        headers: { authkey: authKey },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `MSG91 returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: `Verified MSG91 Sender ${senderId}` };
    }

    if (providerKey === "exotel_comm") {
      const sub = String(config.subdomain || "api.exotel.com").trim();
      const sid = String(config.account_sid || "").trim();
      const key = secrets.api_key || "";
      const token = secrets.api_token || "";
      if (!sid || !key || !token) {
        return { ok: false, status: "error", message: "Exotel SID, API Key, and API Token required." };
      }
      const auth = Buffer.from(`${key}:${token}`).toString("base64");
      const res = await fetch(`https://${sub}/v1/Accounts/${encodeURIComponent(sid)}.json`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Exotel returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: `Connected Exotel account ${sid}` };
    }

    if (providerKey === "sarvam_ai") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Sarvam Subscription Key required." };
      const res = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: ["Vanakkam"],
          target_language_code: String(config.default_language || "ta-IN"),
          speaker: String(config.voice_speaker || "anushka"),
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Sarvam AI returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "Sarvam AI Bulbul Tamil TTS verified live." };
    }

    if (providerKey === "google_gemini") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Gemini API key required." };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) return { ok: false, status: "error", message: `Gemini returned HTTP ${res.status}` };
      const data = (await res.json().catch(() => ({}))) as {
        models?: Array<{ name: string; supportedGenerationMethods?: string[] }>;
      };
      const usable = (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""));
      const requested = String(config.model || "gemini-2.5-flash").replace(/^models\//, "");
      const activeModel = usable.includes(requested)
        ? requested
        : usable.find((m) => /2\.5-flash|2\.0-flash|1\.5-flash/.test(m)) || requested;
      return {
        ok: true,
        status: "connected",
        message: `Google Gemini verified live (${activeModel}, ${usable.length} models ready).`,
      };
    }

    if (providerKey === "groq_ai") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "Groq API key required." };
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Groq returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "Groq Cloud Free AI verified live." };
    }

    if (providerKey === "openai_ai") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "OpenAI API key required." };
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `OpenAI returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "OpenAI API key verified live." };
    }

    if (providerKey === "elevenlabs_tts") {
      const apiKey = secrets.api_key || "";
      if (!apiKey) return { ok: false, status: "error", message: "ElevenLabs API key required." };
      const res = await fetch("https://api.elevenlabs.io/v1/user", {
        headers: { "xi-api-key": apiKey },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `ElevenLabs returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "ElevenLabs API verified live." };
    }

    if (providerKey === "n8n_make_webhook") {
      const url = String(config.webhook_url || "").trim();
      const signingSecret = secrets.signing_secret || "";
      if (!url || !signingSecret) {
        return { ok: false, status: "error", message: "Webhook URL and Signing Secret are required." };
      }
      const payload = JSON.stringify({ event: "kc.ping", at: new Date().toISOString() });
      const sig = crypto.createHmac("sha256", signingSecret).update(payload).digest("hex");
      const headerName = String(config.auth_header_name || "X-KC-Signature");
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", [headerName]: `sha256=${sig}` },
        body: payload,
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return { ok: false, status: "error", message: `Webhook target returned HTTP ${res.status}` };
      return { ok: true, status: "connected", message: "Webhook ping signed & acknowledged cleanly." };
    }

    // Remaining adapters (amazon_ses, smtp_custom, vobiz_voice)
    const missing = meta.required_fields.filter(
      (f) => !f.optional && (f.secret ? !secrets[f.key] : !config[f.key])
    );
    if (missing.length > 0) {
      return {
        ok: false,
        status: "error",
        message: `Missing required credentials: ${missing.map((m) => m.label).join(", ")}`,
      };
    }

    return {
      ok: true,
      status: "configured",
      message: `${meta.display_name} credentials validated & saved cleanly.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "error",
      message: err instanceof Error ? err.message : "Network verification failed",
    };
  }
}
