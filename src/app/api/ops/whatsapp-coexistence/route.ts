import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  decryptSecretValue,
  encryptSecretValue,
  maskSecretValue,
} from "@/lib/ai/crypto";

export interface CoexistenceConfig {
  mode: "coexistence" | "cloud_api_only" | "waha_qr";
  phone_number: string;
  meta_app_id: string;
  config_id: string;
  waba_id: string;
  phone_number_id: string;
  access_token_encrypted: string;
  webhook_verify_token: string;
  status: "not_connected" | "pending_signup" | "connected";
  sync_history_enabled: boolean;
  smb_app_sync_enabled: boolean;
  updated_at: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const FILE_PATH = path.join(DATA_DIR, "whatsapp-coexistence.json");

function defaultConfig(): CoexistenceConfig {
  return {
    mode: "coexistence",
    phone_number: "+91 94882 02320",
    meta_app_id: process.env.META_APP_ID || "",
    config_id: process.env.META_WA_COEXISTENCE_CONFIG_ID || "",
    waba_id: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    phone_number_id: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    access_token_encrypted: process.env.WHATSAPP_ACCESS_TOKEN
      ? encryptSecretValue(process.env.WHATSAPP_ACCESS_TOKEN)
      : "",
    webhook_verify_token: `kc-coex-${crypto.randomBytes(8).toString("hex")}`,
    status: "not_connected",
    sync_history_enabled: true,
    smb_app_sync_enabled: true,
    updated_at: new Date().toISOString(),
  };
}

function readConfig(): CoexistenceConfig {
  try {
    if (!fs.existsSync(FILE_PATH)) {
      const cfg = defaultConfig();
      writeConfig(cfg);
      return cfg;
    }
    const raw = JSON.parse(fs.readFileSync(FILE_PATH, "utf8")) as Partial<CoexistenceConfig>;
    return { ...defaultConfig(), ...raw };
  } catch {
    return defaultConfig();
  }
}

function writeConfig(cfg: CoexistenceConfig) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  cfg.updated_at = new Date().toISOString();
  fs.writeFileSync(FILE_PATH, JSON.stringify(cfg, null, 2), "utf8");
}

function maskConfig(cfg: CoexistenceConfig) {
  const hasToken = Boolean(decryptSecretValue(cfg.access_token_encrypted));
  return {
    mode: cfg.mode,
    phone_number: cfg.phone_number,
    meta_app_id: cfg.meta_app_id,
    config_id: cfg.config_id,
    waba_id: cfg.waba_id,
    phone_number_id: cfg.phone_number_id,
    has_access_token: hasToken,
    access_token_masked: hasToken ? maskSecretValue(cfg.access_token_encrypted) : "",
    webhook_verify_token: cfg.webhook_verify_token,
    status: cfg.status,
    sync_history_enabled: cfg.sync_history_enabled,
    smb_app_sync_enabled: cfg.smb_app_sync_enabled,
    updated_at: cfg.updated_at,
  };
}

export async function GET() {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
  ]);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ config: maskConfig(readConfig()) });
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("Invalid payload", 400);

  const cfg = readConfig();
  if (body.mode === "coexistence" || body.mode === "cloud_api_only" || body.mode === "waha_qr") {
    cfg.mode = body.mode;
  }
  if (typeof body.phone_number === "string") cfg.phone_number = body.phone_number.trim();
  if (typeof body.meta_app_id === "string") cfg.meta_app_id = body.meta_app_id.trim();
  if (typeof body.config_id === "string") cfg.config_id = body.config_id.trim();
  if (typeof body.waba_id === "string") cfg.waba_id = body.waba_id.trim();
  if (typeof body.phone_number_id === "string") cfg.phone_number_id = body.phone_number_id.trim();
  if (typeof body.access_token === "string" && body.access_token.trim()) {
    cfg.access_token_encrypted = encryptSecretValue(body.access_token.trim());
  }
  if (typeof body.sync_history_enabled === "boolean") {
    cfg.sync_history_enabled = body.sync_history_enabled;
  }
  if (typeof body.smb_app_sync_enabled === "boolean") {
    cfg.smb_app_sync_enabled = body.smb_app_sync_enabled;
  }
  if (body.status === "connected" || body.status === "pending_signup" || body.status === "not_connected") {
    cfg.status = body.status;
  }

  // Auto-mark connected if phone_number_id + waba_id + token are all present
  if (cfg.phone_number_id && cfg.waba_id && decryptSecretValue(cfg.access_token_encrypted)) {
    cfg.status = "connected";
  }

  writeConfig(cfg);
  return NextResponse.json({ config: maskConfig(cfg) });
}
