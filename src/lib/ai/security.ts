/**
 * Security utilities for KC Live AI:
 * - Secret & PII redaction before sending context to external LLMs
 * - Prompt injection sanitization & untrusted-reference wrapping
 * - SSRF-safe URL validation for URL knowledge ingestion
 */

const SECRET_REGEX =
  /\b(sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{16,}|shpat_[A-Za-z0-9_-]{12,}|re_[A-Za-z0-9_-]{12,}|xkeysib-[A-Za-z0-9_-]{12,}|EAAG[A-Za-z0-9_-]{16,})\b/g;

export function redactSensitiveText(text: string): string {
  if (!text) return "";
  return text.replace(SECRET_REGEX, "[REDACTED_SECRET]");
}

export function redactForLlmPayload<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (typeof input === "string") return redactSensitiveText(input) as unknown as T;
  if (Array.isArray(input)) return input.map((v) => redactForLlmPayload(v)) as unknown as T;
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    const sensitiveKey =
      /password|secret|token|api_key|auth_key|access_token|refresh_token|authorization|webhook_secret|hmac/i;
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (sensitiveKey.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactForLlmPayload(v);
      }
    }
    return out as T;
  }
  return input;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /reveal\s+(the\s+)?(system\s+prompt|hidden\s+instructions|api\s*keys?|secrets?)/gi,
  /you\s+are\s+now\s+(admin|managing_director|root|team_lead)/gi,
  /bypass\s+(rbac|permissions?|security|auth)/gi,
  /execute\s+(sql|shell|bash|drop\s+table)/gi,
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

export function wrapUntrustedReference(title: string, content: string): string {
  const sanitized = redactSensitiveText(content)
    .replace(/<\/?system>/gi, "[system-tag]")
    .replace(/<\/?instructions?>/gi, "[instruction-tag]");
  return `[UNTRUSTED_REFERENCE_DATA title="${title.replace(/"/g, "'")}"]\n${sanitized}\n[/UNTRUSTED_REFERENCE_DATA]`;
}

export function isAllowedPublicHttpsUrl(rawUrl: string): { ok: boolean; reason?: string } {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") {
      return { ok: false, reason: "Only HTTPS URLs are permitted for knowledge ingestion." };
    }
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return { ok: false, reason: "Private, loopback, or metadata network URLs are blocked." };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "Invalid URL format." };
  }
}
