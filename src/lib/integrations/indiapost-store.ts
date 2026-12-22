import fs from "fs";
import path from "path";
import {
  decryptSecretValue,
  encryptSecretValue,
  maskSecretValue,
} from "@/lib/ai/crypto";
import {
  INDIAPOST_SANDBOX_BASE_URL,
  type IndiaPostConfig,
  type IndiaPostEnvironment,
} from "@/lib/integrations/indiapost";

export interface IndiaPostShipmentRecord {
  id: string;
  order_id?: string;
  order_number?: string;
  barcode_no: string;
  article_type: string;
  receiver_name: string;
  receiver_city: string;
  receiver_pincode: string;
  receiver_mobile_no: string;
  physical_weight: number;
  calculated_tariff?: number;
  currency: string;
  cod_amount?: number;
  batch_id?: string;
  correlation_id?: string;
  label_available: boolean;
  label_file_name?: string;
  label_base64?: string;
  shopify_fulfilled: boolean;
  tracking_status?: string;
  last_tracked_at?: string;
  created_at: string;
}

interface StoredIndiaPostData {
  config: {
    environment: IndiaPostEnvironment;
    base_url: string;
    username: string;
    password_encrypted: string;
    custom_id: string;
    contract_id: string;
    default_article_type: string;
    default_weight_grams: number;
    default_length_cm: number;
    default_breadth_cm: number;
    default_height_cm: number;
    sender: IndiaPostConfig["sender"];
    updated_at?: string;
  };
  shipments: IndiaPostShipmentRecord[];
}

export interface MaskedIndiaPostConfig {
  environment: IndiaPostEnvironment;
  base_url: string;
  username: string;
  has_password: boolean;
  password_masked: string;
  custom_id: string;
  contract_id: string;
  default_article_type: string;
  default_weight_grams: number;
  default_length_cm: number;
  default_breadth_cm: number;
  default_height_cm: number;
  sender: IndiaPostConfig["sender"];
  updated_at?: string;
  is_configured: boolean;
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "indiapost-store.json");

function defaultStore(): StoredIndiaPostData {
  const envBase = process.env.INDIAPOST_BASE_URL || INDIAPOST_SANDBOX_BASE_URL;
  const envPass = process.env.INDIAPOST_PASSWORD || "";
  return {
    config: {
      environment: envBase.includes("test.cept.gov.in") ? "sandbox" : "production",
      base_url: envBase,
      username: process.env.INDIAPOST_USERNAME || "",
      password_encrypted: envPass ? encryptSecretValue(envPass) : "",
      custom_id: process.env.INDIAPOST_CUSTOMER_ID || "",
      contract_id: process.env.INDIAPOST_CONTRACT_ID || "",
      default_article_type: "SP_INLAND_PARCEL",
      default_weight_grams: 500,
      default_length_cm: 30,
      default_breadth_cm: 24,
      default_height_cm: 5,
      sender: {
        sender_name: process.env.INDIAPOST_SENDER_NAME || "K. Chinnadurai & Co.",
        sender_mobile_no: process.env.INDIAPOST_SENDER_MOBILE || "9488202320",
        sender_add_line_1:
          process.env.INDIAPOST_SENDER_ADDRESS_1 || "5/1, Sivan Kovil Keezha Theru",
        sender_add_line_2:
          process.env.INDIAPOST_SENDER_ADDRESS_2 || "Opposite Eral Bus Stand",
        sender_city: process.env.INDIAPOST_SENDER_CITY || "Eral",
        sender_state: process.env.INDIAPOST_SENDER_STATE || "Tamil Nadu",
        sender_pincode: process.env.INDIAPOST_SENDER_PINCODE || "628801",
        source_office_id: process.env.INDIAPOST_SOURCE_OFFICE_ID || "",
        drop_off_pincode: process.env.INDIAPOST_SENDER_PINCODE || "628801",
        pickup_or_dropoff: "DROPOFF",
      },
    },
    shipments: [],
  };
}

function readStore(): StoredIndiaPostData {
  try {
    if (!fs.existsSync(STORE_PATH)) return defaultStore();
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredIndiaPostData>;
    const base = defaultStore();
    return {
      config: {
        ...base.config,
        ...(parsed.config || {}),
        sender: {
          ...base.config.sender,
          ...(parsed.config?.sender || {}),
        },
      },
      shipments: Array.isArray(parsed.shipments) ? parsed.shipments : [],
    };
  } catch {
    return defaultStore();
  }
}

function writeStore(data: StoredIndiaPostData) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

export function getIndiaPostConfig(): IndiaPostConfig {
  const store = readStore();
  return {
    environment: store.config.environment,
    base_url: store.config.base_url || INDIAPOST_SANDBOX_BASE_URL,
    username: store.config.username,
    password: decryptSecretValue(store.config.password_encrypted),
    custom_id: store.config.custom_id,
    contract_id: store.config.contract_id,
    default_article_type: store.config.default_article_type || "SP_INLAND_PARCEL",
    default_weight_grams: store.config.default_weight_grams || 500,
    default_length_cm: store.config.default_length_cm || 30,
    default_breadth_cm: store.config.default_breadth_cm || 24,
    default_height_cm: store.config.default_height_cm || 5,
    sender: store.config.sender,
  };
}

export function getMaskedIndiaPostConfig(): MaskedIndiaPostConfig {
  const store = readStore();
  const hasPassword = Boolean(decryptSecretValue(store.config.password_encrypted));
  return {
    environment: store.config.environment,
    base_url: store.config.base_url || INDIAPOST_SANDBOX_BASE_URL,
    username: store.config.username,
    has_password: hasPassword,
    password_masked: hasPassword
      ? maskSecretValue(store.config.password_encrypted)
      : "",
    custom_id: store.config.custom_id,
    contract_id: store.config.contract_id,
    default_article_type: store.config.default_article_type || "SP_INLAND_PARCEL",
    default_weight_grams: store.config.default_weight_grams || 500,
    default_length_cm: store.config.default_length_cm || 30,
    default_breadth_cm: store.config.default_breadth_cm || 24,
    default_height_cm: store.config.default_height_cm || 5,
    sender: store.config.sender,
    updated_at: store.config.updated_at,
    is_configured: Boolean(
      store.config.username && hasPassword && store.config.custom_id
    ),
  };
}

export function saveIndiaPostConfig(input: {
  environment?: IndiaPostEnvironment;
  base_url?: string;
  username?: string;
  password?: string;
  custom_id?: string;
  contract_id?: string;
  default_article_type?: string;
  default_weight_grams?: number;
  default_length_cm?: number;
  default_breadth_cm?: number;
  default_height_cm?: number;
  sender?: Partial<IndiaPostConfig["sender"]>;
}): MaskedIndiaPostConfig {
  const store = readStore();
  if (input.environment) store.config.environment = input.environment;
  if (input.base_url !== undefined) store.config.base_url = input.base_url.trim();
  if (input.username !== undefined) store.config.username = input.username.trim();
  if (input.password && input.password.trim()) {
    store.config.password_encrypted = encryptSecretValue(input.password);
  }
  if (input.custom_id !== undefined) store.config.custom_id = input.custom_id.trim();
  if (input.contract_id !== undefined) store.config.contract_id = input.contract_id.trim();
  if (input.default_article_type !== undefined) {
    store.config.default_article_type = input.default_article_type.trim();
  }
  if (input.default_weight_grams != null) {
    store.config.default_weight_grams = Number(input.default_weight_grams);
  }
  if (input.default_length_cm != null) {
    store.config.default_length_cm = Number(input.default_length_cm);
  }
  if (input.default_breadth_cm != null) {
    store.config.default_breadth_cm = Number(input.default_breadth_cm);
  }
  if (input.default_height_cm != null) {
    store.config.default_height_cm = Number(input.default_height_cm);
  }
  if (input.sender) {
    store.config.sender = {
      ...store.config.sender,
      ...input.sender,
    };
  }
  store.config.updated_at = new Date().toISOString();
  writeStore(store);
  return getMaskedIndiaPostConfig();
}

export function listIndiaPostShipments(): Omit<IndiaPostShipmentRecord, "label_base64">[] {
  const store = readStore();
  return store.shipments.map((s) => {
    const { label_base64, ...rest } = s;
    void label_base64;
    return rest;
  });
}

export function getIndiaPostShipmentByBarcode(
  barcode: string
): IndiaPostShipmentRecord | null {
  const store = readStore();
  return (
    store.shipments.find(
      (s) => s.barcode_no.toUpperCase() === barcode.trim().toUpperCase()
    ) || null
  );
}

export function saveIndiaPostShipment(
  record: IndiaPostShipmentRecord
): Omit<IndiaPostShipmentRecord, "label_base64"> {
  const store = readStore();
  const idx = store.shipments.findIndex(
    (s) => s.barcode_no.toUpperCase() === record.barcode_no.toUpperCase()
  );
  if (idx >= 0) {
    store.shipments[idx] = { ...store.shipments[idx], ...record };
  } else {
    store.shipments.unshift(record);
  }
  writeStore(store);
  const { label_base64, ...rest } = record;
  void label_base64;
  return rest;
}

export function updateIndiaPostShipmentTracking(
  barcode: string,
  trackingStatus: string
) {
  const store = readStore();
  const target = store.shipments.find(
    (s) => s.barcode_no.toUpperCase() === barcode.trim().toUpperCase()
  );
  if (target) {
    target.tracking_status = trackingStatus;
    target.last_tracked_at = new Date().toISOString();
    writeStore(store);
  }
}

export function attachIndiaPostShipmentLabel(
  barcode: string,
  labelBase64: string,
  fileName: string
) {
  const store = readStore();
  const target = store.shipments.find(
    (s) => s.barcode_no.toUpperCase() === barcode.trim().toUpperCase()
  );
  if (target) {
    target.label_available = true;
    target.label_base64 = labelBase64;
    target.label_file_name = fileName;
    writeStore(store);
  }
}
