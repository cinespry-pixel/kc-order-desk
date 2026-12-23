import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  formatIstTimestamp,
  getIstDateKey,
  type OpsPlatformSource,
  type OpsProcessingStatus,
} from "@/lib/ops-workflow";

export interface OpsStaffAccount {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  title: string;
  is_active: boolean;
  password_hash: string; // scrypt hash (empty until password set)
  created_at: string;
  last_active_at: string | null;
}

export interface OpsOrderLock {
  order_id: string;
  staff_id: string;
  staff_name: string;
  platform: OpsPlatformSource;
  locked_at: string;
  expires_at: string;
}

export interface OpsOrderNote {
  id: string;
  author_id: string;
  author_name: string;
  platform: OpsPlatformSource;
  text: string;
  created_at: string;
}

export interface OpsOrderState {
  order_id: string;
  order_number?: string;
  processing_status: OpsProcessingStatus;
  packed_item_ids: string[];
  customization_verified: boolean;
  notes: OpsOrderNote[];
  barcodes: string[]; // Supports partial fulfillment & multiple shipments per order
  idempotency_keys: string[];
  shopify_fulfill_pending_retry: boolean;
  shopify_fulfill_error: string | null;
  last_processed_by_id: string | null;
  last_processed_by_name: string | null;
  last_updated_at: string;
}

export interface OpsActivityLog {
  id: string;
  staff_id: string;
  staff_name: string;
  is_system: boolean;
  order_id: string | null;
  order_number: string | null;
  action: string;
  stage_completed?: OpsProcessingStatus | null;
  previous_value: string | null;
  updated_value: string | null;
  timestamp: string; // UTC ISO
  timestamp_ist: string; // Formatted IST
  date_key_ist: string; // YYYY-MM-DD IST
  platform: OpsPlatformSource;
  shipment_ref: string | null;
  status: "success" | "failure";
  error_message: string | null;
}

interface OpsStoreData {
  staff: OpsStaffAccount[];
  locks: Record<string, OpsOrderLock>;
  orders: Record<string, OpsOrderState>;
  activity_logs: OpsActivityLog[]; // Append-only immutable ledger
  failed_shopify_retries: Array<{
    id: string;
    order_id: string;
    order_number: string;
    barcode_no: string;
    tracking_url: string;
    error_message: string;
    attempts: number;
    created_at: string;
    last_attempt_at: string;
  }>;
  updated_at: string;
}

export const LOCK_TTL_MS = 15 * 60 * 1000; // 15 minutes auto-expiration

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "kc-ops-store.json");

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const [, salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function defaultStaff(): OpsStaffAccount[] {
  const now = new Date().toISOString();
  return [
    {
      id: "staff-admin",
      name: "Team Lead / Admin",
      email: "admin@kchinnaduraiandco.com",
      role: "admin",
      title: "Team Lead / Administrator",
      is_active: true,
      password_hash: "",
      created_at: now,
      last_active_at: null,
    },
    {
      id: "staff-iswarya",
      name: "Iswarya",
      email: "iswarya@kchinnaduraiandco.com",
      role: "staff",
      title: "Order Operations",
      is_active: true,
      password_hash: "",
      created_at: now,
      last_active_at: null,
    },
    {
      id: "staff-nithiya",
      name: "Nithiya",
      email: "nithiya@kchinnaduraiandco.com",
      role: "staff",
      title: "Order Operations",
      is_active: true,
      password_hash: "",
      created_at: now,
      last_active_at: null,
    },
    {
      id: "staff-sasi",
      name: "Sasi",
      email: "sasi@kchinnaduraiandco.com",
      role: "staff",
      title: "Dispatch & Shipping",
      is_active: true,
      password_hash: "",
      created_at: now,
      last_active_at: null,
    },
    {
      id: "staff-kumutha",
      name: "Kumutha",
      email: "kumutha@kchinnaduraiandco.com",
      role: "staff",
      title: "Packing & Dispatch",
      is_active: true,
      password_hash: "",
      created_at: now,
      last_active_at: null,
    },
  ];
}

function defaultStore(): OpsStoreData {
  return {
    staff: defaultStaff(),
    locks: {},
    orders: {},
    activity_logs: [],
    failed_shopify_retries: [],
    updated_at: new Date().toISOString(),
  };
}

function readStore(): OpsStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const seed = defaultStore();
      writeStore(seed);
      return seed;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<OpsStoreData>;
    const base = defaultStore();
    return {
      staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : base.staff,
      locks: parsed.locks && typeof parsed.locks === "object" ? parsed.locks : {},
      orders: parsed.orders && typeof parsed.orders === "object" ? parsed.orders : {},
      activity_logs: Array.isArray(parsed.activity_logs) ? parsed.activity_logs : [],
      failed_shopify_retries: Array.isArray(parsed.failed_shopify_retries)
        ? parsed.failed_shopify_retries
        : [],
      updated_at: parsed.updated_at || base.updated_at,
    };
  } catch {
    return defaultStore();
  }
}

function writeStore(data: OpsStoreData) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  data.updated_at = new Date().toISOString();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

function pruneExpiredLocks(store: OpsStoreData): boolean {
  const now = Date.now();
  let changed = false;
  for (const [orderId, lock] of Object.entries(store.locks)) {
    if (!lock || new Date(lock.expires_at).getTime() <= now) {
      delete store.locks[orderId];
      changed = true;
    }
  }
  return changed;
}

/* ---------------- STAFF MANAGEMENT (No assignment / allocation) ---------------- */

export function listOpsStaff(): Array<Omit<OpsStaffAccount, "password_hash"> & { has_password: boolean }> {
  const store = readStore();
  return store.staff.map((s) => {
    const { password_hash, ...rest } = s;
    return { ...rest, has_password: Boolean(password_hash) };
  });
}

export function createOpsStaff(input: {
  name: string;
  email: string;
  role: "admin" | "staff";
  title?: string;
  password?: string;
}) {
  const store = readStore();
  const cleanEmail = input.email.trim().toLowerCase();
  if (store.staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
    throw new Error("A staff account with this email already exists.");
  }
  const acct: OpsStaffAccount = {
    id: `staff-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    email: cleanEmail,
    role: input.role,
    title: input.title?.trim() || (input.role === "admin" ? "Team Lead / Administrator" : "Order Operations"),
    is_active: true,
    password_hash: input.password ? hashPassword(input.password) : "",
    created_at: new Date().toISOString(),
    last_active_at: null,
  };
  store.staff.push(acct);
  writeStore(store);
  const { password_hash, ...rest } = acct;
  return { ...rest, has_password: Boolean(password_hash) };
}

export function updateOpsStaff(
  id: string,
  patch: {
    name?: string;
    title?: string;
    role?: "admin" | "staff";
    is_active?: boolean;
    password?: string;
  }
) {
  const store = readStore();
  const target = store.staff.find((s) => s.id === id);
  if (!target) throw new Error("Staff account not found.");
  if (patch.name) target.name = patch.name.trim();
  if (patch.title) target.title = patch.title.trim();
  if (patch.role) target.role = patch.role;
  if (patch.is_active !== undefined) target.is_active = patch.is_active;
  if (patch.password && patch.password.trim().length >= 6) {
    target.password_hash = hashPassword(patch.password);
  }
  writeStore(store);
  const { password_hash, ...rest } = target;
  return { ...rest, has_password: Boolean(password_hash) };
}

/* ---------------- TEMPORARY ORDER PROCESSING LOCKS ---------------- */

export function getActiveOrderLock(orderId: string): OpsOrderLock | null {
  const store = readStore();
  if (pruneExpiredLocks(store)) writeStore(store);
  return store.locks[orderId] || null;
}

export function listActiveLocks(): OpsOrderLock[] {
  const store = readStore();
  if (pruneExpiredLocks(store)) writeStore(store);
  return Object.values(store.locks);
}

export function acquireOrderLock(input: {
  order_id: string;
  staff_id: string;
  staff_name: string;
  platform: OpsPlatformSource;
  ttl_ms?: number;
}): { ok: boolean; lock: OpsOrderLock; message?: string } {
  const store = readStore();
  pruneExpiredLocks(store);
  const existing = store.locks[input.order_id];
  if (existing && existing.staff_id !== input.staff_id) {
    return {
      ok: false,
      lock: existing,
      message: `Currently being processed by ${existing.staff_name}.`,
    };
  }
  const now = Date.now();
  const lock: OpsOrderLock = {
    order_id: input.order_id,
    staff_id: input.staff_id,
    staff_name: input.staff_name,
    platform: input.platform,
    locked_at: existing?.locked_at || new Date(now).toISOString(),
    expires_at: new Date(now + (input.ttl_ms || LOCK_TTL_MS)).toISOString(),
  };
  store.locks[input.order_id] = lock;
  writeStore(store);
  return { ok: true, lock };
}

export function releaseOrderLock(orderId: string, staffId: string, force = false): boolean {
  const store = readStore();
  const existing = store.locks[orderId];
  if (!existing) return true;
  if (!force && existing.staff_id !== staffId) {
    return false;
  }
  delete store.locks[orderId];
  writeStore(store);
  return true;
}

/* ---------------- ORDER WORKFLOW STATE & NOTES ---------------- */

export function getOpsOrderState(orderId: string): OpsOrderState | null {
  const store = readStore();
  return store.orders[orderId] || null;
}

export function getAllOpsOrderStates(): Record<string, OpsOrderState> {
  return readStore().orders;
}

function ensureOrderState(
  store: OpsStoreData,
  orderId: string,
  orderNumber?: string,
  defaultStatus: OpsProcessingStatus = "new_order"
): OpsOrderState {
  if (!store.orders[orderId]) {
    store.orders[orderId] = {
      order_id: orderId,
      order_number: orderNumber,
      processing_status: defaultStatus,
      packed_item_ids: [],
      customization_verified: false,
      notes: [],
      barcodes: [],
      idempotency_keys: [],
      shopify_fulfill_pending_retry: false,
      shopify_fulfill_error: null,
      last_processed_by_id: null,
      last_processed_by_name: null,
      last_updated_at: new Date().toISOString(),
    };
  } else if (orderNumber && !store.orders[orderId].order_number) {
    store.orders[orderId].order_number = orderNumber;
  }
  return store.orders[orderId];
}

export function transitionOpsOrderStatus(input: {
  order_id: string;
  order_number?: string;
  new_status: OpsProcessingStatus;
  staff_id: string;
  staff_name: string;
  platform: OpsPlatformSource;
  shipment_ref?: string | null;
  note?: string;
}): OpsOrderState {
  const store = readStore();
  pruneExpiredLocks(store);
  const existingLock = store.locks[input.order_id];
  if (existingLock && existingLock.staff_id !== input.staff_id && input.platform !== "system") {
    throw new Error(`Currently being processed by ${existingLock.staff_name}.`);
  }

  const state = ensureOrderState(store, input.order_id, input.order_number);
  const prev = state.processing_status;
  state.processing_status = input.new_status;
  state.last_processed_by_id = input.staff_id;
  state.last_processed_by_name = input.staff_name;
  state.last_updated_at = new Date().toISOString();

  if (input.shipment_ref && !state.barcodes.includes(input.shipment_ref)) {
    state.barcodes.push(input.shipment_ref);
  }
  if (input.note && input.note.trim()) {
    state.notes.unshift({
      id: crypto.randomUUID(),
      author_id: input.staff_id,
      author_name: input.staff_name,
      platform: input.platform,
      text: input.note.trim(),
      created_at: new Date().toISOString(),
    });
  }

  const staffAcct = store.staff.find((s) => s.id === input.staff_id);
  if (staffAcct) staffAcct.last_active_at = new Date().toISOString();

  appendActivityLogInternal(store, {
    staff_id: input.staff_id,
    staff_name: input.staff_name,
    is_system: input.platform === "system",
    order_id: input.order_id,
    order_number: state.order_number || input.order_number || null,
    action: `Changed status to ${input.new_status}`,
    stage_completed: input.new_status,
    previous_value: prev,
    updated_value: input.new_status,
    platform: input.platform,
    shipment_ref: input.shipment_ref || null,
    status: "success",
    error_message: null,
  });

  writeStore(store);
  return state;
}

export function updateOpsOrderPacking(input: {
  order_id: string;
  order_number?: string;
  packed_item_ids?: string[];
  customization_verified?: boolean;
  staff_id: string;
  staff_name: string;
  platform: OpsPlatformSource;
}): OpsOrderState {
  const store = readStore();
  pruneExpiredLocks(store);
  const existingLock = store.locks[input.order_id];
  if (existingLock && existingLock.staff_id !== input.staff_id) {
    throw new Error(`Currently being processed by ${existingLock.staff_name}.`);
  }
  const state = ensureOrderState(store, input.order_id, input.order_number);
  if (Array.isArray(input.packed_item_ids)) {
    state.packed_item_ids = Array.from(new Set(input.packed_item_ids));
  }
  if (input.customization_verified !== undefined) {
    state.customization_verified = input.customization_verified;
  }
  state.last_processed_by_id = input.staff_id;
  state.last_processed_by_name = input.staff_name;
  state.last_updated_at = new Date().toISOString();

  appendActivityLogInternal(store, {
    staff_id: input.staff_id,
    staff_name: input.staff_name,
    is_system: false,
    order_id: input.order_id,
    order_number: state.order_number || input.order_number || null,
    action: "Updated packing verification checklist",
    previous_value: null,
    updated_value: `${state.packed_item_ids.length} item(s) verified${state.customization_verified ? ", customization confirmed" : ""}`,
    platform: input.platform,
    shipment_ref: null,
    status: "success",
    error_message: null,
  });

  writeStore(store);
  return state;
}

export function addOpsOrderNote(input: {
  order_id: string;
  order_number?: string;
  text: string;
  staff_id: string;
  staff_name: string;
  platform: OpsPlatformSource;
}): OpsOrderState {
  const store = readStore();
  const state = ensureOrderState(store, input.order_id, input.order_number);
  state.notes.unshift({
    id: crypto.randomUUID(),
    author_id: input.staff_id,
    author_name: input.staff_name,
    platform: input.platform,
    text: input.text.trim(),
    created_at: new Date().toISOString(),
  });
  state.last_processed_by_id = input.staff_id;
  state.last_processed_by_name = input.staff_name;
  state.last_updated_at = new Date().toISOString();

  appendActivityLogInternal(store, {
    staff_id: input.staff_id,
    staff_name: input.staff_name,
    is_system: false,
    order_id: input.order_id,
    order_number: state.order_number || input.order_number || null,
    action: "Added internal note",
    previous_value: null,
    updated_value: input.text.trim().slice(0, 140),
    platform: input.platform,
    shipment_ref: null,
    status: "success",
    error_message: null,
  });

  writeStore(store);
  return state;
}

/* ---------------- DUPLICATE BOOKING IDEMPOTENCY & RETRY QUEUE ---------------- */

export function checkAndReserveIdempotencyKey(orderId: string, key: string): boolean {
  const store = readStore();
  const state = ensureOrderState(store, orderId);
  if (state.idempotency_keys.includes(key)) return false;
  state.idempotency_keys.push(key);
  writeStore(store);
  return true;
}

export function recordFailedShopifyFulfillRetry(input: {
  order_id: string;
  order_number: string;
  barcode_no: string;
  tracking_url: string;
  error_message: string;
}) {
  const store = readStore();
  const state = ensureOrderState(store, input.order_id, input.order_number);
  state.shopify_fulfill_pending_retry = true;
  state.shopify_fulfill_error = input.error_message;
  if (!state.barcodes.includes(input.barcode_no)) {
    state.barcodes.push(input.barcode_no);
  }
  const existing = store.failed_shopify_retries.find(
    (r) => r.order_id === input.order_id && r.barcode_no === input.barcode_no
  );
  if (existing) {
    existing.attempts += 1;
    existing.error_message = input.error_message;
    existing.last_attempt_at = new Date().toISOString();
  } else {
    store.failed_shopify_retries.unshift({
      id: crypto.randomUUID(),
      order_id: input.order_id,
      order_number: input.order_number,
      barcode_no: input.barcode_no,
      tracking_url: input.tracking_url,
      error_message: input.error_message,
      attempts: 1,
      created_at: new Date().toISOString(),
      last_attempt_at: new Date().toISOString(),
    });
  }
  writeStore(store);
}

export function clearFailedShopifyFulfillRetry(orderId: string, barcodeNo: string) {
  const store = readStore();
  const state = store.orders[orderId];
  if (state) {
    state.shopify_fulfill_pending_retry = false;
    state.shopify_fulfill_error = null;
  }
  store.failed_shopify_retries = store.failed_shopify_retries.filter(
    (r) => !(r.order_id === orderId && r.barcode_no === barcodeNo)
  );
  writeStore(store);
}

export function listFailedShopifyRetries() {
  return readStore().failed_shopify_retries;
}

/* ---------------- IMMUTABLE ACTIVITY LOGS (APPEND-ONLY) ---------------- */

function appendActivityLogInternal(
  store: OpsStoreData,
  entry: Omit<OpsActivityLog, "id" | "timestamp" | "timestamp_ist" | "date_key_ist">
) {
  const now = new Date();
  const log: OpsActivityLog = {
    id: crypto.randomUUID(),
    timestamp: now.toISOString(),
    timestamp_ist: formatIstTimestamp(now),
    date_key_ist: getIstDateKey(now),
    ...entry,
  };
  store.activity_logs.unshift(log);
  // Keep up to 10,000 immutable records in local store
  if (store.activity_logs.length > 10000) {
    store.activity_logs.length = 10000;
  }
  return log;
}

export function appendOpsActivityLog(
  entry: Omit<OpsActivityLog, "id" | "timestamp" | "timestamp_ist" | "date_key_ist">
): OpsActivityLog {
  const store = readStore();
  const log = appendActivityLogInternal(store, entry);
  writeStore(store);
  return log;
}

export function queryOpsActivityLogs(filters?: {
  orderId?: string;
  staffId?: string;
  platform?: OpsPlatformSource;
  status?: "success" | "failure";
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  limit?: number;
}): OpsActivityLog[] {
  const store = readStore();
  const q = (filters?.search || "").trim().toLowerCase();
  return store.activity_logs
    .filter((l) => {
      if (filters?.orderId && l.order_id !== filters.orderId) return false;
      if (filters?.staffId && l.staff_id !== filters.staffId) return false;
      if (filters?.platform && l.platform !== filters.platform) return false;
      if (filters?.status && l.status !== filters.status) return false;
      if (filters?.dateFrom && l.date_key_ist < filters.dateFrom) return false;
      if (filters?.dateTo && l.date_key_ist > filters.dateTo) return false;
      if (q) {
        const hay = `${l.staff_name} ${l.order_number || ""} ${l.action} ${l.updated_value || ""} ${l.shipment_ref || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .slice(0, filters?.limit || 300);
}

/* ---------------- STAFF PERFORMANCE (UNIQUE ORDERS, NO INFLATION) ---------------- */

export interface StaffPerformanceRow {
  staff_id: string;
  staff_name: string;
  title: string;
  is_active: boolean;
  orders_verified: number;
  orders_packed: number;
  shipments_booked: number;
  orders_dispatched: number;
  issues_resolved: number;
  failed_operations: number;
  total_unique_orders: number;
  total_actions: number;
}

export function computeStaffPerformance(filters?: {
  dateFrom?: string;
  dateTo?: string;
}): StaffPerformanceRow[] {
  const store = readStore();
  const logs = store.activity_logs.filter((l) => {
    if (l.is_system) return false;
    if (filters?.dateFrom && l.date_key_ist < filters.dateFrom) return false;
    if (filters?.dateTo && l.date_key_ist > filters.dateTo) return false;
    return true;
  });

  return store.staff
    .filter((s) => s.role === "staff" || logs.some((l) => l.staff_id === s.id))
    .map((s) => {
      const mine = logs.filter((l) => l.staff_id === s.id || l.staff_name === s.name);
      const uniqueBy = (predicate: (l: OpsActivityLog) => boolean) =>
        new Set(mine.filter(predicate).map((l) => l.order_id || l.id)).size;

      const orders_verified = uniqueBy(
        (l) =>
          l.status === "success" &&
          (l.stage_completed === "ready_to_pack" || l.stage_completed === "verification")
      );
      const orders_packed = uniqueBy(
        (l) => l.status === "success" && l.stage_completed === "packed"
      );
      const shipments_booked = uniqueBy(
        (l) => l.status === "success" && l.stage_completed === "indiapost_booked"
      );
      const orders_dispatched = uniqueBy(
        (l) => l.status === "success" && l.stage_completed === "dispatched"
      );
      const issues_resolved = uniqueBy(
        (l) =>
          l.status === "success" &&
          (l.previous_value === "address_issue" ||
            l.previous_value === "customer_confirmation_required" ||
            l.previous_value === "on_hold") &&
          l.stage_completed !== "on_hold"
      );
      const failed_operations = mine.filter((l) => l.status === "failure").length;
      const total_unique_orders = new Set(
        mine.map((l) => l.order_id).filter(Boolean)
      ).size;

      return {
        staff_id: s.id,
        staff_name: s.name,
        title: s.title,
        is_active: s.is_active,
        orders_verified,
        orders_packed,
        shipments_booked,
        orders_dispatched,
        issues_resolved,
        failed_operations,
        total_unique_orders,
        total_actions: mine.length,
      };
    });
}
