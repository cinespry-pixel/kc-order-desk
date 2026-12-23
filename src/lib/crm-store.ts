import crypto from "crypto";
import fs from "fs";
import path from "path";
import { formatIstTimestamp, getIstDateKey } from "@/lib/ops-workflow";

export type CrmChannel =
  | "whatsapp"
  | "instagram_dm"
  | "instagram_comment"
  | "gmail"
  | "sms"
  | "phone"
  | "youtube_comment";

export type CrmConversationStatus =
  | "new"
  | "awaiting_customer"
  | "needs_attention"
  | "follow_up"
  | "resolved";

export interface CrmMessage {
  id: string;
  direction: "inbound" | "outbound" | "internal_note";
  sender_type: "customer" | "staff" | "ai";
  sender_id: string;
  sender_name: string;
  text: string;
  channel: CrmChannel;
  created_at: string;
  timestamp_ist: string;
  attachments?: Array<{ name: string; url: string; type: string }>;
}

export interface CrmConversationLock {
  conversation_id: string;
  staff_id: string;
  staff_name: string;
  locked_at: string;
  expires_at: string;
}

export interface CrmConversation {
  id: string;
  channel: CrmChannel;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  customer_handle: string | null;
  status: CrmConversationStatus;
  unread_count: number;
  tags: string[];
  follow_up_at: string | null;
  last_message_preview: string;
  last_message_at: string;
  last_inbound_at: string | null;
  first_response_at: string | null;
  first_response_ms: number | null;
  last_responded_by_id: string | null;
  last_responded_by_name: string | null;
  ai_handled: boolean;
  requires_human_approval: boolean;
  intent: string | null;
  sentiment: "positive" | "neutral" | "frustrated" | "urgent" | null;
  summary: string | null;
  is_missed_call?: boolean;
  messages: CrmMessage[];
  created_at: string;
  updated_at: string;
}

export interface CrmActivityLog {
  id: string;
  actor_type: "staff" | "ai" | "system";
  actor_id: string;
  actor_name: string;
  conversation_id: string | null;
  channel: CrmChannel | null;
  action: string;
  details: string | null;
  timestamp: string;
  timestamp_ist: string;
  date_key_ist: string;
}

interface CrmStoreData {
  conversations: CrmConversation[];
  locks: Record<string, CrmConversationLock>;
  activity_logs: CrmActivityLog[];
  updated_at: string;
}

export const CRM_LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes
const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "kc-crm-store.json");

function readStore(): CrmStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const empty: CrmStoreData = {
        conversations: [],
        locks: {},
        activity_logs: [],
        updated_at: new Date().toISOString(),
      };
      writeStore(empty);
      return empty;
    }
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as Partial<CrmStoreData>;
    return {
      conversations: Array.isArray(raw.conversations) ? raw.conversations : [],
      locks: raw.locks && typeof raw.locks === "object" ? raw.locks : {},
      activity_logs: Array.isArray(raw.activity_logs) ? raw.activity_logs : [],
      updated_at: raw.updated_at || new Date().toISOString(),
    };
  } catch {
    return {
      conversations: [],
      locks: {},
      activity_logs: [],
      updated_at: new Date().toISOString(),
    };
  }
}

function writeStore(data: CrmStoreData) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  data.updated_at = new Date().toISOString();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

function pruneLocks(store: CrmStoreData): boolean {
  const now = Date.now();
  let changed = false;
  for (const [id, lock] of Object.entries(store.locks)) {
    if (!lock || new Date(lock.expires_at).getTime() <= now) {
      delete store.locks[id];
      changed = true;
    }
  }
  return changed;
}

function appendLog(
  store: CrmStoreData,
  entry: Omit<CrmActivityLog, "id" | "timestamp" | "timestamp_ist" | "date_key_ist">
) {
  const now = new Date();
  store.activity_logs.unshift({
    id: crypto.randomUUID(),
    timestamp: now.toISOString(),
    timestamp_ist: formatIstTimestamp(now),
    date_key_ist: getIstDateKey(now),
    ...entry,
  });
  if (store.activity_logs.length > 10000) store.activity_logs.length = 10000;
}

export function getChannelHealth(): Array<{
  channel: CrmChannel;
  label: string;
  connected: boolean;
  status_label: string;
}> {
  const hasWa = Boolean(
    (process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) ||
      fs.existsSync(path.join(DATA_DIR, "whatsapp-coexistence.json"))
  );
  const hasIg = Boolean(process.env.INSTAGRAM_ACCESS_TOKEN || process.env.META_APP_ID);
  const hasGmail = Boolean(process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID);
  const hasSms = Boolean(process.env.TWILIO_ACCOUNT_SID || process.env.SMS_API_KEY);
  const hasPhone = Boolean(process.env.EXOTEL_API_KEY || process.env.TELEPHONY_API_KEY);
  const hasYt = Boolean(process.env.YOUTUBE_API_KEY);

  return [
    {
      channel: "whatsapp",
      label: "WhatsApp",
      connected: hasWa,
      status_label: hasWa ? "Configured" : "Not configured",
    },
    {
      channel: "instagram_dm",
      label: "Instagram DMs",
      connected: hasIg,
      status_label: hasIg ? "Configured" : "Not configured",
    },
    {
      channel: "instagram_comment",
      label: "Instagram Comments",
      connected: hasIg,
      status_label: hasIg ? "Configured" : "Not configured",
    },
    {
      channel: "gmail",
      label: "Gmail",
      connected: hasGmail,
      status_label: hasGmail ? "Configured" : "Not configured",
    },
    {
      channel: "sms",
      label: "SMS",
      connected: hasSms,
      status_label: hasSms ? "Configured" : "Not configured",
    },
    {
      channel: "phone",
      label: "Phone & Missed Calls",
      connected: hasPhone,
      status_label: hasPhone ? "Configured" : "Not configured",
    },
    {
      channel: "youtube_comment",
      label: "YouTube Comments",
      connected: hasYt,
      status_label: hasYt ? "Configured" : "Not configured",
    },
  ];
}

export function listCrmConversations(filters?: {
  channel?: CrmChannel;
  status?: CrmConversationStatus;
  search?: string;
}): {
  items: Array<CrmConversation & { lock: CrmConversationLock | null }>;
  counts: {
    all: number;
    unread: number;
    new: number;
    awaiting_customer: number;
    needs_attention: number;
    follow_up: number;
    resolved: number;
    missed_calls: number;
    ai_handled: number;
  };
} {
  const store = readStore();
  if (pruneLocks(store)) writeStore(store);

  const counts = {
    all: store.conversations.length,
    unread: store.conversations.filter((c) => c.unread_count > 0).length,
    new: store.conversations.filter((c) => c.status === "new").length,
    awaiting_customer: store.conversations.filter((c) => c.status === "awaiting_customer").length,
    needs_attention: store.conversations.filter((c) => c.status === "needs_attention").length,
    follow_up: store.conversations.filter((c) => c.status === "follow_up").length,
    resolved: store.conversations.filter((c) => c.status === "resolved").length,
    missed_calls: store.conversations.filter((c) => c.channel === "phone" && c.is_missed_call).length,
    ai_handled: store.conversations.filter((c) => c.ai_handled).length,
  };

  const q = (filters?.search || "").trim().toLowerCase();
  const items = store.conversations
    .filter((c) => {
      if (filters?.channel && c.channel !== filters.channel) return false;
      if (filters?.status && c.status !== filters.status) return false;
      if (q) {
        const hay = `${c.customer_name} ${c.customer_phone || ""} ${c.customer_email || ""} ${c.customer_handle || ""} ${c.last_message_preview} ${c.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime())
    .map((c) => ({ ...c, lock: store.locks[c.id] || null }));

  return { items, counts };
}

export function getCrmConversation(id: string): {
  conversation: CrmConversation | null;
  lock: CrmConversationLock | null;
} {
  const store = readStore();
  if (pruneLocks(store)) writeStore(store);
  const conversation = store.conversations.find((c) => c.id === id) || null;
  return { conversation, lock: conversation ? store.locks[id] || null : null };
}

export function ingestInboundMessage(input: {
  channel: CrmChannel;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_handle?: string | null;
  text: string;
  is_missed_call?: boolean;
}): CrmConversation {
  const store = readStore();
  const now = new Date();
  const nowIso = now.toISOString();

  // Deduplicate existing thread by channel + phone/email/handle
  let conv = store.conversations.find(
    (c) =>
      c.channel === input.channel &&
      ((input.customer_phone && c.customer_phone === input.customer_phone) ||
        (input.customer_email && c.customer_email === input.customer_email) ||
        (input.customer_handle && c.customer_handle === input.customer_handle))
  );

  const msg: CrmMessage = {
    id: crypto.randomUUID(),
    direction: "inbound",
    sender_type: "customer",
    sender_id: input.customer_phone || input.customer_email || input.customer_name,
    sender_name: input.customer_name,
    text: input.text.trim(),
    channel: input.channel,
    created_at: nowIso,
    timestamp_ist: formatIstTimestamp(now),
  };

  if (conv) {
    // Auto-reopen resolved conversations when customer sends a new message!
    if (conv.status === "resolved") {
      conv.status = "new";
      appendLog(store, {
        actor_type: "system",
        actor_id: "system",
        actor_name: "System",
        conversation_id: conv.id,
        channel: conv.channel,
        action: "Reopened conversation on new customer message",
        details: input.text.slice(0, 120),
      });
    }
    conv.messages.push(msg);
    conv.unread_count += 1;
    conv.last_message_preview = input.text.trim().slice(0, 120);
    conv.last_message_at = nowIso;
    if (!conv.last_inbound_at) conv.last_inbound_at = nowIso;
    conv.updated_at = nowIso;
  } else {
    conv = {
      id: crypto.randomUUID(),
      channel: input.channel,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone || null,
      customer_email: input.customer_email || null,
      customer_handle: input.customer_handle || null,
      status: "new",
      unread_count: 1,
      tags: [],
      follow_up_at: null,
      last_message_preview: input.text.trim().slice(0, 120),
      last_message_at: nowIso,
      last_inbound_at: nowIso,
      first_response_at: null,
      first_response_ms: null,
      last_responded_by_id: null,
      last_responded_by_name: null,
      ai_handled: false,
      requires_human_approval: false,
      intent: null,
      sentiment: null,
      summary: null,
      is_missed_call: Boolean(input.is_missed_call),
      messages: [msg],
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.conversations.unshift(conv);
  }

  writeStore(store);
  return conv;
}

export function acquireCrmLock(input: {
  conversation_id: string;
  staff_id: string;
  staff_name: string;
}): { ok: boolean; lock: CrmConversationLock; message?: string } {
  const store = readStore();
  pruneLocks(store);
  const existing = store.locks[input.conversation_id];
  if (existing && existing.staff_id !== input.staff_id) {
    return {
      ok: false,
      lock: existing,
      message: `Currently being replied to by ${existing.staff_name}.`,
    };
  }
  const now = Date.now();
  const lock: CrmConversationLock = {
    conversation_id: input.conversation_id,
    staff_id: input.staff_id,
    staff_name: input.staff_name,
    locked_at: existing?.locked_at || new Date(now).toISOString(),
    expires_at: new Date(now + CRM_LOCK_TTL_MS).toISOString(),
  };
  store.locks[input.conversation_id] = lock;
  writeStore(store);
  return { ok: true, lock };
}

export function releaseCrmLock(conversationId: string, staffId: string, force = false): boolean {
  const store = readStore();
  const existing = store.locks[conversationId];
  if (!existing) return true;
  if (!force && existing.staff_id !== staffId) return false;
  delete store.locks[conversationId];
  writeStore(store);
  return true;
}

export function addCrmReply(input: {
  conversation_id: string;
  text: string;
  is_internal_note?: boolean;
  actor_type: "staff" | "ai";
  actor_id: string;
  actor_name: string;
}): CrmConversation {
  const store = readStore();
  pruneLocks(store);
  const conv = store.conversations.find((c) => c.id === input.conversation_id);
  if (!conv) throw new Error("Conversation not found.");

  if (input.actor_type === "staff") {
    const lock = store.locks[input.conversation_id];
    if (lock && lock.staff_id !== input.actor_id) {
      throw new Error(`Currently being replied to by ${lock.staff_name}.`);
    }
  }

  // Duplicate reply prevention (same text within 15 seconds)
  const cleanText = input.text.trim();
  const recent = conv.messages[conv.messages.length - 1];
  if (
    recent &&
    recent.text === cleanText &&
    recent.direction === (input.is_internal_note ? "internal_note" : "outbound") &&
    Date.now() - new Date(recent.created_at).getTime() < 15000
  ) {
    throw new Error("Duplicate reply blocked — this exact message was just sent.");
  }

  const now = new Date();
  const nowIso = now.toISOString();
  conv.messages.push({
    id: crypto.randomUUID(),
    direction: input.is_internal_note ? "internal_note" : "outbound",
    sender_type: input.actor_type,
    sender_id: input.actor_id,
    sender_name: input.actor_name,
    text: cleanText,
    channel: conv.channel,
    created_at: nowIso,
    timestamp_ist: formatIstTimestamp(now),
  });

  if (!input.is_internal_note) {
    conv.last_message_preview = cleanText.slice(0, 120);
    conv.last_message_at = nowIso;
    conv.unread_count = 0;
    conv.status = "awaiting_customer";
    conv.last_responded_by_id = input.actor_id;
    conv.last_responded_by_name = input.actor_name;
    if (input.actor_type === "ai") conv.ai_handled = true;

    // Automatic first response time tracking
    if (!conv.first_response_at && conv.last_inbound_at) {
      conv.first_response_at = nowIso;
      conv.first_response_ms = Math.max(
        0,
        now.getTime() - new Date(conv.last_inbound_at).getTime()
      );
    }
  }
  conv.updated_at = nowIso;

  appendLog(store, {
    actor_type: input.actor_type,
    actor_id: input.actor_id,
    actor_name: input.actor_name,
    conversation_id: conv.id,
    channel: conv.channel,
    action: input.is_internal_note ? "Added internal note" : "Replied to customer",
    details: cleanText.slice(0, 140),
  });

  writeStore(store);
  return conv;
}

export function updateCrmConversationMeta(input: {
  conversation_id: string;
  staff_id: string;
  staff_name: string;
  status?: CrmConversationStatus;
  tags?: string[];
  follow_up_at?: string | null;
  unread_count?: number;
  summary?: string | null;
  intent?: string | null;
  sentiment?: CrmConversation["sentiment"];
  requires_human_approval?: boolean;
}): CrmConversation {
  const store = readStore();
  const conv = store.conversations.find((c) => c.id === input.conversation_id);
  if (!conv) throw new Error("Conversation not found.");

  const prevStatus = conv.status;
  if (input.status) conv.status = input.status;
  if (Array.isArray(input.tags)) conv.tags = Array.from(new Set(input.tags));
  if (input.follow_up_at !== undefined) conv.follow_up_at = input.follow_up_at;
  if (typeof input.unread_count === "number") conv.unread_count = input.unread_count;
  if (input.summary !== undefined) conv.summary = input.summary;
  if (input.intent !== undefined) conv.intent = input.intent;
  if (input.sentiment !== undefined) conv.sentiment = input.sentiment;
  if (input.requires_human_approval !== undefined) {
    conv.requires_human_approval = input.requires_human_approval;
  }
  conv.updated_at = new Date().toISOString();

  if (input.status && input.status !== prevStatus) {
    appendLog(store, {
      actor_type: "staff",
      actor_id: input.staff_id,
      actor_name: input.staff_name,
      conversation_id: conv.id,
      channel: conv.channel,
      action: `Changed conversation status: ${prevStatus} → ${input.status}`,
      details: null,
    });
  }

  writeStore(store);
  return conv;
}

export function listCrmActivityLogs(filters?: {
  staffId?: string;
  actorType?: "staff" | "ai" | "system";
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}): CrmActivityLog[] {
  const store = readStore();
  return store.activity_logs
    .filter((l) => {
      if (filters?.staffId && l.actor_id !== filters.staffId) return false;
      if (filters?.actorType && l.actor_type !== filters.actorType) return false;
      if (filters?.dateFrom && l.date_key_ist < filters.dateFrom) return false;
      if (filters?.dateTo && l.date_key_ist > filters.dateTo) return false;
      return true;
    })
    .slice(0, filters?.limit || 300);
}

export function computeCrmStaffAccountability(filters?: {
  dateFrom?: string;
  dateTo?: string;
}) {
  const store = readStore();
  const names = ["Iswarya", "Nithiya", "Sasi", "Kumutha"];
  const logs = store.activity_logs.filter((l) => {
    if (l.actor_type !== "staff") return false;
    if (filters?.dateFrom && l.date_key_ist < filters.dateFrom) return false;
    if (filters?.dateTo && l.date_key_ist > filters.dateTo) return false;
    return true;
  });

  const rows = names.map((name) => {
    const mine = logs.filter((l) => l.actor_name.toLowerCase().includes(name.toLowerCase()));
    const handledIds = new Set(mine.map((l) => l.conversation_id).filter(Boolean));
    const resolvedIds = new Set(
      mine.filter((l) => l.action.includes("→ resolved")).map((l) => l.conversation_id).filter(Boolean)
    );
    const followUps = mine.filter((l) => l.action.includes("follow_up")).length;

    const myConvs = store.conversations.filter(
      (c) =>
        c.last_responded_by_name &&
        c.last_responded_by_name.toLowerCase().includes(name.toLowerCase()) &&
        typeof c.first_response_ms === "number"
    );
    const avgFirstRespSec =
      myConvs.length > 0
        ? Math.round(
            myConvs.reduce((s, c) => s + Number(c.first_response_ms || 0), 0) /
              myConvs.length /
              1000
          )
        : null;

    return {
      staff_name: name,
      conversations_handled: handledIds.size,
      unique_enquiries_resolved: resolvedIds.size,
      avg_first_response_sec: avgFirstRespSec,
      follow_ups_completed: followUps,
      total_actions: mine.length,
    };
  });

  const aiActionsCount = store.activity_logs.filter((l) => l.actor_type === "ai").length;
  return { rows, ai_actions_count: aiActionsCount };
}
