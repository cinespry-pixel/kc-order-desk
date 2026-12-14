import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  AiActionAuditRecord,
  AiConversationRecord,
  AiStoredMessage,
  AiUsageLogRecord,
  AiUserMemoryRecord,
  AiUserPreferences,
} from "@/lib/ai/types";
import type { SessionContext } from "@/lib/types";

const DEFAULT_PREFS: AiUserPreferences = {
  memory_enabled: true,
  preferred_language: "auto_match",
  preferred_personality: "auto_adaptive",
  response_length: "balanced",
  tts_enabled: false,
};

async function getDevAiOs() {
  const dev = await import("@/lib/dev-fixtures");
  const state = dev.readDevState();
  if (!state.aiOs) {
    state.aiOs = {
      knowledgeDocs: [],
      knowledgeChunks: [],
      conversations: [],
      messages: [],
      memories: [],
      userPrefs: {},
      insights: [],
      usageLogs: [],
      actionAudits: [],
    };
    dev.writeDevState(state);
  }
  return { dev, state, ai: state.aiOs };
}

export async function getUserAiPreferences(session: SessionContext): Promise<AiUserPreferences> {
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    return { ...DEFAULT_PREFS, ...(ai.userPrefs[session.user.id] || {}) } as AiUserPreferences;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_PREFS;
  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_prefs:${session.user.id}`)
    .maybeSingle();
  return { ...DEFAULT_PREFS, ...((data?.value as Partial<AiUserPreferences>) || {}) };
}

export async function saveUserAiPreferences(
  session: SessionContext,
  patch: Partial<AiUserPreferences>
): Promise<AiUserPreferences> {
  const current = await getUserAiPreferences(session);
  const next = { ...current, ...patch };
  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.userPrefs[session.user.id] = next as unknown as Record<string, unknown>;
    dev.writeDevState(state);
    return next;
  }
  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("application_settings").upsert({
      key: `ai_prefs:${session.user.id}`,
      value: next,
      updated_by: session.user.id,
    });
  }
  return next;
}

export async function listUserConversations(
  session: SessionContext,
  opts: { search?: string; includeArchived?: boolean } = {}
): Promise<AiConversationRecord[]> {
  let rows: AiConversationRecord[] = [];
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    rows = ((ai.conversations as unknown as AiConversationRecord[]) || []).filter(
      (c) => c.user_id === session.user.id
    );
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("ai_conversations")
        .select("*")
        .eq("user_id", session.user.id)
        .order("is_pinned", { ascending: false })
        .order("last_message_at", { ascending: false })
        .limit(100);
      if (!error && data) {
        rows = data as AiConversationRecord[];
      } else {
        const { data: fb } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", `ai_chats:${session.user.id}`)
          .maybeSingle();
        rows = ((fb?.value as { conversations?: AiConversationRecord[] })?.conversations) || [];
      }
    }
  }

  return rows
    .filter((c) => !c.is_temporary && (opts.includeArchived || !c.is_archived))
    .filter((c) =>
      opts.search
        ? `${c.title} ${c.summary || ""}`.toLowerCase().includes(opts.search.toLowerCase())
        : true
    )
    .sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime();
    });
}

export async function createOrGetConversation(
  session: SessionContext,
  input: {
    id?: string;
    title?: string;
    is_temporary?: boolean;
    personality?: AiConversationRecord["personality"];
  }
): Promise<AiConversationRecord> {
  const now = new Date().toISOString();
  const record: AiConversationRecord = {
    id: input.id || crypto.randomUUID(),
    user_id: session.user.id,
    title: input.title?.trim() || "New Conversation",
    summary: null,
    is_pinned: false,
    is_archived: false,
    is_temporary: Boolean(input.is_temporary),
    personality: input.personality || "auto_adaptive",
    preferred_model: null,
    last_message_at: now,
    created_at: now,
    updated_at: now,
  };

  if (record.is_temporary) return record;

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    const list = (ai.conversations as unknown as AiConversationRecord[]) || [];
    const existing = list.find((c) => c.id === record.id && c.user_id === session.user.id);
    if (existing) return existing;
    list.unshift(record);
    ai.conversations = list as unknown as Array<Record<string, unknown>>;
    dev.writeDevState(state);
    return record;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return record;
  const { data: existing, error: selErr } = await admin
    .from("ai_conversations")
    .select("*")
    .eq("id", record.id)
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (!selErr && existing) return existing as AiConversationRecord;

  if (!selErr) {
    const { error: insErr } = await admin.from("ai_conversations").insert(record);
    if (!insErr) return record;
  }

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_chats:${session.user.id}`)
    .maybeSingle();
  const fbObj = (fb?.value || { conversations: [], messages: [] }) as {
    conversations: AiConversationRecord[];
    messages: AiStoredMessage[];
  };
  const found = fbObj.conversations.find((c) => c.id === record.id);
  if (found) return found;
  fbObj.conversations.unshift(record);
  await admin.from("application_settings").upsert({
    key: `ai_chats:${session.user.id}`,
    value: fbObj,
    updated_by: session.user.id,
  });
  return record;
}

export async function mutateConversation(
  session: SessionContext,
  id: string,
  action: "rename" | "pin" | "archive" | "delete" | "summarize",
  title?: string
) {
  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    const list = (ai.conversations as unknown as AiConversationRecord[]) || [];
    const target = list.find((c) => c.id === id && c.user_id === session.user.id);
    if (!target) throw new Error("Conversation not found");
    if (action === "delete") {
      ai.conversations = list.filter((c) => !(c.id === id && c.user_id === session.user.id)) as unknown as Array<Record<string, unknown>>;
      ai.messages = (ai.messages || []).filter((m) => m.conversation_id !== id);
    } else {
      if (action === "rename" && title) target.title = title.trim();
      if (action === "summarize" && title) target.summary = title.trim();
      if (action === "pin") target.is_pinned = !target.is_pinned;
      if (action === "archive") target.is_archived = !target.is_archived;
      target.updated_at = new Date().toISOString();
    }
    dev.writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return;

  if (action === "delete") {
    const { error } = await admin
      .from("ai_conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", session.user.id);
    if (!error) return;
  } else {
    const { data: existing, error: selErr } = await admin
      .from("ai_conversations")
      .select("*")
      .eq("id", id)
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (!selErr && existing) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (action === "rename" && title) patch.title = title.trim();
      if (action === "summarize" && title) patch.summary = title.trim();
      if (action === "pin") patch.is_pinned = !existing.is_pinned;
      if (action === "archive") patch.is_archived = !existing.is_archived;
      await admin
        .from("ai_conversations")
        .update(patch)
        .eq("id", id)
        .eq("user_id", session.user.id);
      return;
    }
  }

  // Application settings fallback
  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_chats:${session.user.id}`)
    .maybeSingle();
  const fbObj = (fb?.value || { conversations: [], messages: [] }) as {
    conversations: AiConversationRecord[];
    messages: AiStoredMessage[];
  };
  if (action === "delete") {
    fbObj.conversations = fbObj.conversations.filter((c) => c.id !== id);
    fbObj.messages = fbObj.messages.filter((m) => m.conversation_id !== id);
  } else {
    const target = fbObj.conversations.find((c) => c.id === id);
    if (target) {
      if (action === "rename" && title) target.title = title.trim();
      if (action === "summarize" && title) target.summary = title.trim();
      if (action === "pin") target.is_pinned = !target.is_pinned;
      if (action === "archive") target.is_archived = !target.is_archived;
      target.updated_at = new Date().toISOString();
    }
  }
  await admin.from("application_settings").upsert({
    key: `ai_chats:${session.user.id}`,
    value: fbObj,
    updated_by: session.user.id,
  });
}

export async function listConversationMessages(
  session: SessionContext,
  conversationId: string
): Promise<AiStoredMessage[]> {
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    return ((ai.messages as unknown as AiStoredMessage[]) || []).filter(
      (m) => m.conversation_id === conversationId && m.user_id === session.user.id
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin
    .from("ai_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: true });
  if (!error && data) return data as AiStoredMessage[];

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_chats:${session.user.id}`)
    .maybeSingle();
  const fbObj = (fb?.value || { messages: [] }) as { messages?: AiStoredMessage[] };
  return (fbObj.messages || []).filter((m) => m.conversation_id === conversationId);
}

export async function appendConversationMessage(
  session: SessionContext,
  message: Omit<AiStoredMessage, "id" | "created_at" | "user_id">
): Promise<AiStoredMessage> {
  const now = new Date().toISOString();
  const row: AiStoredMessage = {
    ...message,
    id: crypto.randomUUID(),
    user_id: session.user.id,
    created_at: now,
  };

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.messages.push(row as unknown as Record<string, unknown>);
    const conv = (ai.conversations as unknown as AiConversationRecord[]).find(
      (c) => c.id === message.conversation_id && c.user_id === session.user.id
    );
    if (conv) {
      conv.last_message_at = now;
      if (conv.title === "New Conversation" && message.role === "user") {
        conv.title = message.content.slice(0, 52);
      }
    }
    dev.writeDevState(state);
    return row;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return row;
  const { error } = await admin.from("ai_messages").insert(row);
  if (!error) {
    const updatePatch: Record<string, unknown> = { last_message_at: now };
    if (message.role === "user") {
      const { data: c } = await admin
        .from("ai_conversations")
        .select("title")
        .eq("id", message.conversation_id)
        .maybeSingle();
      if (c?.title === "New Conversation") {
        updatePatch.title = message.content.slice(0, 52);
      }
    }
    await admin
      .from("ai_conversations")
      .update(updatePatch)
      .eq("id", message.conversation_id)
      .eq("user_id", session.user.id);
    return row;
  }

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_chats:${session.user.id}`)
    .maybeSingle();
  const fbObj = (fb?.value || { conversations: [], messages: [] }) as {
    conversations: AiConversationRecord[];
    messages: AiStoredMessage[];
  };
  fbObj.messages.push(row);
  const conv = fbObj.conversations.find((c) => c.id === message.conversation_id);
  if (conv) {
    conv.last_message_at = now;
    if (conv.title === "New Conversation" && message.role === "user") {
      conv.title = message.content.slice(0, 52);
    }
  }
  await admin.from("application_settings").upsert({
    key: `ai_chats:${session.user.id}`,
    value: fbObj,
    updated_by: session.user.id,
  });
  return row;
}

export async function listUserMemories(session: SessionContext): Promise<AiUserMemoryRecord[]> {
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    return ((ai.memories as unknown as AiUserMemoryRecord[]) || []).filter(
      (m) => m.user_id === session.user.id
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin
    .from("ai_user_memories")
    .select("*")
    .eq("user_id", session.user.id)
    .order("updated_at", { ascending: false });
  if (!error && data) return data as AiUserMemoryRecord[];

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", `ai_memories:${session.user.id}`)
    .maybeSingle();
  return ((fb?.value as { memories?: AiUserMemoryRecord[] })?.memories) || [];
}

export async function upsertUserMemory(
  session: SessionContext,
  input: {
    id?: string;
    memory_key: string;
    content: string;
    category: AiUserMemoryRecord["category"];
    approved?: boolean;
  }
): Promise<AiUserMemoryRecord> {
  const now = new Date().toISOString();
  const record: AiUserMemoryRecord = {
    id: input.id || crypto.randomUUID(),
    user_id: session.user.id,
    memory_key: input.memory_key.trim().toLowerCase().replace(/\s+/g, "_").slice(0, 60),
    content: input.content.trim().slice(0, 1000),
    category: input.category,
    approved: input.approved ?? true,
    created_at: now,
    updated_at: now,
  };

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    const list = (ai.memories as unknown as AiUserMemoryRecord[]) || [];
    const idx = list.findIndex(
      (m) => m.user_id === session.user.id && (m.id === record.id || m.memory_key === record.memory_key)
    );
    if (idx >= 0) list[idx] = { ...list[idx], ...record, id: list[idx].id };
    else list.unshift(record);
    ai.memories = list as unknown as Array<Record<string, unknown>>;
    dev.writeDevState(state);
    return record;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return record;
  const { error } = await admin
    .from("ai_user_memories")
    .upsert(record, { onConflict: "user_id,memory_key" });
  if (!error) return record;

  const existing = await listUserMemories(session);
  const next = existing.filter((m) => m.memory_key !== record.memory_key && m.id !== record.id);
  next.unshift(record);
  await admin.from("application_settings").upsert({
    key: `ai_memories:${session.user.id}`,
    value: { memories: next },
    updated_by: session.user.id,
  });
  return record;
}

export async function deleteUserMemory(session: SessionContext, memoryId: string) {
  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.memories = (ai.memories || []).filter(
      (m) => !(m.id === memoryId && m.user_id === session.user.id)
    );
    dev.writeDevState(state);
    return;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { error } = await admin
    .from("ai_user_memories")
    .delete()
    .eq("id", memoryId)
    .eq("user_id", session.user.id);
  if (error) {
    const existing = await listUserMemories(session);
    await admin.from("application_settings").upsert({
      key: `ai_memories:${session.user.id}`,
      value: { memories: existing.filter((m) => m.id !== memoryId) },
      updated_by: session.user.id,
    });
  }
}

export async function recordAiUsageLog(
  session: SessionContext,
  entry: Omit<AiUsageLogRecord, "id" | "created_at" | "user_id">
) {
  const row: AiUsageLogRecord = {
    id: crypto.randomUUID(),
    user_id: session.user.id,
    ...entry,
    created_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.usageLogs.unshift(row as unknown as Record<string, unknown>);
    ai.usageLogs = ai.usageLogs.slice(0, 300);
    dev.writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { error } = await admin.from("ai_usage_logs").insert(row);
  if (error) {
    const { data: fb } = await admin
      .from("application_settings")
      .select("value")
      .eq("key", "kc_ai_usage_fallback")
      .maybeSingle();
    const list = ((fb?.value as { logs?: AiUsageLogRecord[] })?.logs) || [];
    list.unshift(row);
    await admin.from("application_settings").upsert({
      key: "kc_ai_usage_fallback",
      value: { logs: list.slice(0, 150) },
      updated_by: session.user.id,
    });
  }
}

export async function listAiUsageLogs(session: SessionContext): Promise<AiUsageLogRecord[]> {
  let rows: AiUsageLogRecord[] = [];
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    rows = (ai.usageLogs as unknown as AiUsageLogRecord[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("ai_usage_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(150);
      if (!error && data) {
        rows = data as AiUsageLogRecord[];
      } else {
        const { data: fb } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "kc_ai_usage_fallback")
          .maybeSingle();
        rows = ((fb?.value as { logs?: AiUsageLogRecord[] })?.logs) || [];
      }
    }
  }

  if (["team_lead", "managing_director", "ecommerce_manager"].includes(session.user.role_id)) {
    return rows;
  }
  return rows.filter((r) => r.user_id === session.user.id);
}

export async function recordAiActionAudit(
  session: SessionContext,
  entry: Omit<AiActionAuditRecord, "id" | "created_at" | "user_id">
) {
  const row: AiActionAuditRecord = {
    id: crypto.randomUUID(),
    user_id: session.user.id,
    ...entry,
    created_at: new Date().toISOString(),
  };
  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.actionAudits.unshift(row as unknown as Record<string, unknown>);
    ai.actionAudits = ai.actionAudits.slice(0, 200);
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from("ai_action_audit").insert(row);
    if (error) {
      const { data: fb } = await admin
        .from("application_settings")
        .select("value")
        .eq("key", "kc_ai_action_audits_fallback")
        .maybeSingle();
      const list = ((fb?.value as { logs?: AiActionAuditRecord[] })?.logs) || [];
      list.unshift(row);
      await admin.from("application_settings").upsert({
        key: "kc_ai_action_audits_fallback",
        value: { logs: list.slice(0, 120) },
        updated_by: session.user.id,
      });
    }
  }
  return row;
}

export async function listAiActionAudits(session: SessionContext): Promise<AiActionAuditRecord[]> {
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    const all = (ai.actionAudits as unknown as AiActionAuditRecord[]) || [];
    return ["team_lead", "managing_director"].includes(session.user.role_id)
      ? all
      : all.filter((a) => a.user_id === session.user.id);
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin
    .from("ai_action_audit")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows: AiActionAuditRecord[] =
    !error && data
      ? (data as AiActionAuditRecord[])
      : (((
          await admin
            .from("application_settings")
            .select("value")
            .eq("key", "kc_ai_action_audits_fallback")
            .maybeSingle()
        ).data?.value as { logs?: AiActionAuditRecord[] })?.logs) || [];

  return ["team_lead", "managing_director"].includes(session.user.role_id)
    ? rows
    : rows.filter((a) => a.user_id === session.user.id);
}
