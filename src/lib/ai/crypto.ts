import crypto from "crypto";

const ENC_PREFIX = "kc-enc-v1:";

function deriveAesKey(): Buffer {
  const rawSecret =
    process.env.AI_CREDENTIALS_ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "kc-workspace-local-dev-key-v2";
  return crypto.createHash("sha256").update(rawSecret).digest();
}

export function encryptSecretValue(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return "";
  if (clean.startsWith(ENC_PREFIX)) return clean;

  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecretValue(stored: string | null | undefined): string {
  if (!stored) return "";
  const clean = stored.trim();
  if (!clean.startsWith(ENC_PREFIX)) {
    // Transparent migration for legacy plaintext keys already stored prior to v2
    return clean;
  }

  try {
    const rest = clean.slice(ENC_PREFIX.length);
    const [ivB64, tagB64, dataB64] = rest.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return "";
    const key = deriveAesKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return dec.toString("utf8");
  } catch {
    return "";
  }
}

export function maskSecretValue(plaintextOrEncrypted: string | null | undefined): string {
  const raw = decryptSecretValue(plaintextOrEncrypted);
  if (!raw) return "";
  if (raw.length <= 10) return "••••••••";
  return `${raw.slice(0, 6)}••••••${raw.slice(-4)}`;
}
