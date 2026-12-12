import crypto from "crypto";

export interface WhatsAppConfig {
  phoneNumberId: string;
  businessAccountId?: string;
  accessToken: string;
  apiVersion: string;
  verifyToken?: string;
  appSecret?: string;
  dryRun: boolean;
}

export function getWhatsAppServerConfig(): WhatsAppConfig | null {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const dryRun = process.env.WHATSAPP_DRY_RUN !== "false";

  if (
    !phoneNumberId ||
    !accessToken ||
    phoneNumberId.includes("your_whatsapp") ||
    accessToken.includes("your_permanent")
  ) {
    if (dryRun) {
      return {
        phoneNumberId: "DRY_RUN_PHONE_ID",
        accessToken: "DRY_RUN_TOKEN",
        apiVersion: process.env.WHATSAPP_API_VERSION || "v21.0",
        verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
        appSecret: process.env.WHATSAPP_APP_SECRET,
        dryRun: true,
      };
    }
    return null;
  }

  return {
    phoneNumberId,
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    accessToken,
    apiVersion: process.env.WHATSAPP_API_VERSION || "v21.0",
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
    appSecret: process.env.WHATSAPP_APP_SECRET,
    dryRun,
  };
}

export function verifyWhatsAppWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function computeNextRetryIso(attempts: number): string {
  // Exponential backoff: 2m, 4m, 8m, 16m
  const delayMinutes = Math.pow(2, Math.max(1, attempts));
  return new Date(Date.now() + delayMinutes * 60 * 1000).toISOString();
}

export interface WhatsAppSendResult {
  ok: boolean;
  dryRun: boolean;
  metaMessageId: string | null;
  error?: string;
}

export async function dispatchWhatsAppMessage(
  config: WhatsAppConfig,
  params: {
    toE164: string;
    renderedText: string;
    templateName?: string;
    languageCode?: string;
    templateVariables?: string[];
    forceDryRun?: boolean;
  }
): Promise<WhatsAppSendResult> {
  const isDryRun = Boolean(params.forceDryRun ?? config.dryRun);

  if (isDryRun) {
    return {
      ok: true,
      dryRun: true,
      metaMessageId: `wamid.dryrun.${crypto.randomUUID()}`,
    };
  }

  const endpoint = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
  const to = params.toE164.replace(/^\+/, "");

  const body = params.templateName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: {
          name: params.templateName,
          language: { code: params.languageCode || "en" },
          components:
            params.templateVariables && params.templateVariables.length > 0
              ? [
                  {
                    type: "body",
                    parameters: params.templateVariables.map((val) => ({
                      type: "text",
                      text: val,
                    })),
                  },
                ]
              : undefined,
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: params.renderedText },
      };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const json = (await res.json()) as {
    messages?: Array<{ id: string }>;
    error?: { message: string; code?: number };
  };

  if (!res.ok || json.error) {
    return {
      ok: false,
      dryRun: false,
      metaMessageId: null,
      error: json.error?.message || `Meta Cloud API HTTP ${res.status}`,
    };
  }

  return {
    ok: true,
    dryRun: false,
    metaMessageId: json.messages?.[0]?.id || null,
  };
}
