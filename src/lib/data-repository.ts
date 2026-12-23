import crypto from "crypto";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { computeBalancedAllocations } from "@/lib/operations/allocation";
import { evaluateEscalationRules } from "@/lib/operations/escalations";
import { computeDashboardMetrics } from "@/lib/operations/metrics";
import {
  buildDailyClosingReportText,
  buildMorningManagementReportText,
  buildStaffReportText,
} from "@/lib/operations/reports";
import {
  dispatchWhatsAppMessage,
  getWhatsAppServerConfig,
  testWhatsAppConnection,
} from "@/lib/integrations/whatsapp";
import {
  createExplicitShopifyFulfillment,
  createShopifyDraftCheckout,
  exchangeShopifyClientCredentials,
  exchangeShopifyOAuthCode,
  fetchShopifyCatalogProducts,
  fetchShopifyOrdersPage,
  getShopifyServerConfig,
  normalizeShopifyGraphqlOrder,
  refreshShopifyOAuthToken,
  testShopifyConnection,
  verifyShopifyOAuthHmac,
} from "@/lib/integrations/shopify";
import {
  fetchInstagramLiveStats,
} from "@/lib/integrations/instagram";
import { getIstBusinessDate, getIstTimeHHMM, isWorkingDayIst } from "@/lib/timezone";
import type {
  ApplicationSettings,
  AttendanceSession,
  AuditLog,
  ChatMessage,
  ContentComment,
  ContentIdea,
  ContentReferenceLink,
  ContentStage,
  CustomerAppConfig,
  CustomerOrderStatusView,
  DashboardMetrics,
  EscalationHistoryItem,
  EscalationRule,
  HoldReasonCode,
  InstagramAccountStats,
  InternalNote,
  InternalOrderStatus,
  NotificationQueueItem,
  NotificationRecipient,
  NotificationSchedule,
  NotificationTemplate,
  Order,
  OrderPriority,
  OrderStatusHistory,
  PendingReason,
  Profile,
  SessionContext,
  ShopifyStore,
  StaffMember,
  StorefrontProduct,
  SyncLog,
  TaskCategory,
  TaskStatus,
  TaskUpdateItem,
  TeamTask,
  WebhookEvent,
} from "@/lib/types";

export const DEV_SESSION_COOKIE = "kc_dev_uid";

export function isDevFixtureMode(): boolean {
  if (isSupabaseServerConfigured()) return false;
  return process.env.KC_DEV_FIXTURE_MODE === "true" || process.env.NODE_ENV !== "production";
}

async function getDevLib() {
  return await import("@/lib/dev-fixtures");
}

export async function getCurrentSession(): Promise<SessionContext | null> {
  if (isDevFixtureMode()) {
    const cookieStore = await cookies();
    const uid = cookieStore.get(DEV_SESSION_COOKIE)?.value;
    if (!uid) return null;
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const profile = state.profiles.find((p) => p.id === uid && p.is_active);
    if (!profile) return null;
    const staffProfile =
      state.staffMembers.find((s) => s.id === profile.id) || null;
    return { user: profile, staffProfile, isDevFixture: true };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) return null;

  let staffProfile: StaffMember | null = null;
  if (profile.role_id === "staff") {
    const { data: sm } = await supabase
      .from("staff_members")
      .select("*")
      .eq("id", profile.id)
      .single();
    if (sm) staffProfile = { ...sm, profile };
  }

  return { user: profile as Profile, staffProfile, isDevFixture: false };
}

export async function listOrdersForSession(
  session: SessionContext,
  filters: {
    search?: string;
    internalStatus?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
    assignedStaffId?: string;
    priority?: string;
    overdueOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
  } = {}
): Promise<Order[]> {
  let orders: Order[] = [];

  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    orders = state.orders;
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return [];

    const allRows: Record<string, unknown>[] = [];
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      const { data, error } = await supabase
        .from("orders")
        .select("*, items:order_items(*), staff:staff_members(id, profile:profiles(full_name))")
        .order("shopify_created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      allRows.push(...data);
      if (data.length < pageSize) break;
      offset += pageSize;
    }

    orders = allRows.map((row) => {
      const staffJoined = row.staff as { profile?: { full_name?: string } } | null;
      const itemsList = (row.items as Array<Record<string, unknown>> | undefined) || [];
      return {
        ...row,
        total_amount: Number(row.total_amount),
        assigned_staff_name: staffJoined?.profile?.full_name || null,
        items: itemsList.map((it) => ({
          ...it,
          unit_price: Number(it.unit_price),
        })),
      } as Order;
    });
  }

  const now = Date.now();
  return orders.filter((o) => {
    if (filters.internalStatus && filters.internalStatus !== "all") {
      if (o.internal_status !== filters.internalStatus) return false;
    }
    if (filters.paymentStatus && filters.paymentStatus !== "all") {
      if (filters.paymentStatus === "pending_group") {
        if (
          o.shopify_payment_status !== "pending" &&
          o.shopify_payment_status !== "authorized" &&
          o.shopify_payment_status !== "partially_paid"
        ) {
          return false;
        }
      } else if (o.shopify_payment_status !== filters.paymentStatus) {
        return false;
      }
    }
    if (filters.fulfillmentStatus && filters.fulfillmentStatus !== "all") {
      if (filters.fulfillmentStatus === "unfulfilled_group") {
        if (
          o.is_cancelled ||
          (o.shopify_fulfillment_status !== "unfulfilled" &&
            o.shopify_fulfillment_status !== "partial")
        ) {
          return false;
        }
      } else if (o.shopify_fulfillment_status !== filters.fulfillmentStatus) {
        return false;
      }
    }
    if (filters.assignedStaffId && filters.assignedStaffId !== "all") {
      if (filters.assignedStaffId === "unassigned") {
        if (o.assigned_staff_id !== null) return false;
      } else if (o.assigned_staff_id !== filters.assignedStaffId) {
        return false;
      }
    }
    if (filters.priority && filters.priority !== "all") {
      if (o.priority !== filters.priority) return false;
    }
    if (filters.overdueOnly) {
      const overdue =
        !o.is_cancelled &&
        o.internal_status !== "completed" &&
        o.shopify_fulfillment_status !== "fulfilled" &&
        now > new Date(o.due_at).getTime();
      if (!overdue) return false;
    }
    if (filters.dateFrom && o.business_date < filters.dateFrom) return false;
    if (filters.dateTo && o.business_date > filters.dateTo) return false;

    if (filters.search && filters.search.trim() !== "") {
      const q = filters.search.trim().toLowerCase();
      const hay = [
        o.shopify_order_number,
        o.customer_name,
        o.customer_phone || "",
        o.assigned_staff_name || "",
        ...o.items.map((i) => `${i.product_title} ${i.sku || ""}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort(
    (a, b) =>
      new Date(b.shopify_created_at).getTime() - new Date(a.shopify_created_at).getTime()
  );
}

export async function getOrderDetailForSession(
  session: SessionContext,
  orderId: string
): Promise<{
  order: Order;
  history: OrderStatusHistory[];
  notes: InternalNote[];
} | null> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return null;
    return {
      order,
      history: state.statusHistory
        .filter((h) => h.order_id === orderId)
        .sort((a, b) => b.changed_at.localeCompare(a.changed_at)),
      notes: state.internalNotes
        .filter((n) => n.order_id === orderId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: row } = await supabase
    .from("orders")
    .select("*, items:order_items(*), staff:staff_members(id, profile:profiles(full_name))")
    .eq("id", orderId)
    .single();

  if (!row) return null;

  const [{ data: history }, { data: notes }] = await Promise.all([
    supabase
      .from("order_status_history")
      .select("*, actor:profiles(full_name)")
      .eq("order_id", orderId)
      .order("changed_at", { ascending: false }),
    supabase
      .from("internal_notes")
      .select("*, author:profiles(full_name)")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false }),
  ]);

  const staffJoined = row.staff as { profile?: { full_name?: string } } | null;
  const order: Order = {
    ...row,
    total_amount: Number(row.total_amount),
    assigned_staff_name: staffJoined?.profile?.full_name || null,
    items: (row.items || []).map((it: Record<string, unknown>) => ({
      ...it,
      unit_price: Number(it.unit_price),
    })),
  } as Order;

  return {
    order,
    history: (history || []).map((h) => ({
      ...h,
      changed_by_name: (h.actor as { full_name?: string } | null)?.full_name || "System",
    })) as OrderStatusHistory[],
    notes: (notes || []).map((n) => ({
      ...n,
      author_name: (n.author as { full_name?: string } | null)?.full_name || "Staff",
    })) as InternalNote[],
  };
}

export async function deleteOrderForSession(
  session: SessionContext,
  orderId: string
): Promise<{ deleted: true; order_number: string }> {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can permanently delete an order");
  }

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const target = state.orders.find(
      (o) => o.id === orderId || o.shopify_order_number.toLowerCase() === orderId.toLowerCase()
    );
    if (!target) throw new Error("Order not found");

    state.orders = state.orders.filter((o) => o.id !== target.id);
    state.statusHistory = state.statusHistory.filter((h) => h.order_id !== target.id);
    state.internalNotes = state.internalNotes.filter((n) => n.order_id !== target.id);
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "order_deleted",
      entity_type: "orders",
      entity_id: target.id,
      metadata: {
        shopify_order_number: target.shopify_order_number,
        customer_name: target.customer_name,
      },
      created_at: new Date().toISOString(),
    });
    writeDevState(state);
    return { deleted: true, order_number: target.shopify_order_number };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");

  const { data: existing } = await admin
    .from("orders")
    .select("id, shopify_order_number, customer_name")
    .eq("id", orderId)
    .maybeSingle();

  if (!existing) throw new Error("Order not found");

  const { error } = await admin.from("orders").delete().eq("id", existing.id);
  if (error) throw new Error(error.message);

  await admin.from("audit_logs").insert({
    actor_id: session.user.id,
    action: "order_deleted",
    entity_type: "orders",
    entity_id: existing.id,
    metadata: {
      shopify_order_number: existing.shopify_order_number,
      customer_name: existing.customer_name,
    },
  });

  return { deleted: true, order_number: existing.shopify_order_number };
}

export async function getDashboardDataForSession(
  session: SessionContext,
  options: { dateFrom?: string; dateTo?: string } = {}
): Promise<DashboardMetrics> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return computeDashboardMetrics({
      orders: state.orders,
      staff: state.staffMembers,
      pendingReasons: state.pendingReasons,
      auditLogs: state.auditLogs,
      shopifyStore: state.shopifyStore,
      queue: state.queue,
      whatsappDryRun: state.settings.whatsapp_config.dry_run,
      whatsappConfigured: Boolean(
        getWhatsAppServerConfig({
          ...state.whatsappSecrets,
          api_version: state.settings.whatsapp_config.api_version,
          dry_run: state.settings.whatsapp_config.dry_run,
        })
      ),
      dateFrom: options.dateFrom,
      dateTo: options.dateTo,
    });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");

  const [orders, staff, pendingReasons, auditLogs, storesRes, queueRes, settingsRes] =
    await Promise.all([
      listOrdersForSession(session),
      listStaffMembers(session),
      listPendingReasons(session),
      listAuditLogs(session, 12),
      supabase.from("shopify_stores").select("*").eq("is_primary", true).maybeSingle(),
      supabase.from("notification_queue").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.from("application_settings").select("*"),
    ]);

  const waSetting = settingsRes.data?.find((s) => s.key === "whatsapp_config")?.value as
    | { dry_run?: boolean }
    | undefined;

  return computeDashboardMetrics({
    orders,
    staff,
    pendingReasons,
    auditLogs,
    shopifyStore: (storesRes.data as ShopifyStore | null) || null,
    queue: (queueRes.data || []) as NotificationQueueItem[],
    whatsappDryRun: waSetting?.dry_run ?? process.env.WHATSAPP_DRY_RUN !== "false",
    whatsappConfigured: Boolean(getWhatsAppServerConfig()),
    dateFrom: options.dateFrom,
    dateTo: options.dateTo,
  });
}

export async function listStaffMembers(session: SessionContext): Promise<StaffMember[]> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    return readDevState().staffMembers;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("staff_members")
    .select("*, profile:profiles(*)")
    .order("staff_code", { ascending: true });
  return (data || []) as StaffMember[];
}

export async function listTeamProfiles(session: SessionContext): Promise<{
  profiles: Profile[];
  staffMembers: StaffMember[];
}> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return { profiles: state.profiles, staffMembers: state.staffMembers };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { profiles: [], staffMembers: [] };
  const [{ data: profiles }, { data: staffMembers }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at", { ascending: true }),
    supabase.from("staff_members").select("*, profile:profiles(*)").order("staff_code", { ascending: true }),
  ]);
  return {
    profiles: (profiles || []) as Profile[],
    staffMembers: (staffMembers || []) as StaffMember[],
  };
}

export async function listPendingReasons(session: SessionContext): Promise<PendingReason[]> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    return readDevState().pendingReasons;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase.from("pending_reasons").select("*").order("sort_order");
  return (data || []) as PendingReason[];
}

export async function listAuditLogs(session: SessionContext, limit = 100): Promise<AuditLog[]> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    return readDevState().auditLogs.slice(0, limit);
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("audit_logs")
    .select("*, actor:profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data || []).map((row) => ({
    ...row,
    actor_name: (row.actor as { full_name?: string } | null)?.full_name || "System",
  })) as AuditLog[];
}

export async function updateOrderStatus(
  session: SessionContext,
  orderId: string,
  input: {
    new_status: InternalOrderStatus;
    hold_reason_code?: HoldReasonCode | null;
    hold_reason_notes?: string | null;
    notes?: string | null;
    priority?: OrderPriority;
  }
): Promise<Order> {
  if (session.user.role_id === "managing_director") {
    throw new Error("Managing Director has read-only operational access");
  }

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const idx = state.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error("Order not found");
    const order = state.orders[idx];
    const prev = order.internal_status;
    const nowIso = new Date().toISOString();
    const claimedStaffId =
      order.assigned_staff_id ||
      (session.user.role_id === "staff" ? session.user.id : null);
    const claimedStaffName =
      order.assigned_staff_name ||
      (session.user.role_id === "staff" ? session.user.full_name : null);
    const updated: Order = {
      ...order,
      assigned_staff_id: claimedStaffId,
      assigned_staff_name: claimedStaffName,
      assigned_at: order.assigned_at || (claimedStaffId ? nowIso : null),
      internal_status: input.new_status,
      priority: input.priority ?? order.priority,
      hold_reason_code: input.new_status === "on_hold" ? input.hold_reason_code ?? null : null,
      hold_reason_notes: input.new_status === "on_hold" ? input.hold_reason_notes ?? null : null,
      completed_at: input.new_status === "completed" ? order.completed_at || nowIso : null,
      last_status_updated_at: nowIso,
      updated_at: nowIso,
      version: order.version + 1,
    };
    state.orders[idx] = updated;
    state.statusHistory.unshift({
      id: newUuid(),
      order_id: order.id,
      changed_by: session.user.id,
      changed_by_name: session.user.full_name,
      previous_status: prev,
      new_status: input.new_status,
      hold_reason_code: updated.hold_reason_code,
      notes: input.notes ?? null,
      changed_at: nowIso,
    });
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "order_status_updated",
      entity_type: "orders",
      entity_id: order.id,
      metadata: {
        order_number: order.shopify_order_number,
        from: prev,
        to: input.new_status,
        hold_reason: updated.hold_reason_code,
      },
      created_at: nowIso,
    });
    writeDevState(state);
    return updated;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");

  const { data, error } = await supabase.rpc("update_order_status_tx", {
    p_order_id: orderId,
    p_actor_id: session.user.id,
    p_new_status: input.new_status,
    p_hold_reason_code: input.hold_reason_code ?? null,
    p_hold_reason_notes: input.hold_reason_notes ?? null,
    p_notes: input.notes ?? null,
  });

  if (error) throw new Error(error.message);
  if (input.priority && session.user.role_id === "team_lead") {
    await supabase.from("orders").update({ priority: input.priority }).eq("id", orderId);
  }
  const detail = await getOrderDetailForSession(session, orderId);
  return detail?.order || (data as Order);
}

export async function addOrderNote(
  session: SessionContext,
  orderId: string,
  body: string,
  isPinned = false
): Promise<InternalNote> {
  if (session.user.role_id === "managing_director") {
    throw new Error("Managing Director has read-only operational access");
  }
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    const note: InternalNote = {
      id: newUuid(),
      order_id: orderId,
      author_id: session.user.id,
      author_name: session.user.full_name,
      body,
      is_pinned: isPinned,
      created_at: new Date().toISOString(),
    };
    state.internalNotes.unshift(note);
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "internal_note_added",
      entity_type: "orders",
      entity_id: orderId,
      metadata: { order_number: order.shopify_order_number },
      created_at: note.created_at,
    });
    writeDevState(state);
    return note;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("internal_notes")
    .insert({ order_id: orderId, author_id: session.user.id, body, is_pinned: isPinned })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...data, author_name: session.user.full_name } as InternalNote;
}

export async function runAutoAllocation(
  actorId: string | null,
  isDev: boolean
): Promise<{ assignedCount: number; decisions: Array<{ orderId: string; orderNumber: string; staffId: string; staffName: string }> }> {
  if (isDev) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    if (!state.settings.allocation_config.auto_allocate_enabled && !actorId) {
      return { assignedCount: 0, decisions: [] };
    }
    const decisions = computeBalancedAllocations(state.orders, state.staffMembers, {
      maxBatch: state.settings.allocation_config.max_batch_size,
    });
    const nowIso = new Date().toISOString();
    for (const d of decisions) {
      const idx = state.orders.findIndex((o) => o.id === d.orderId);
      if (idx === -1) continue;
      const o = state.orders[idx];
      if (o.internal_status !== "unassigned" || o.assigned_staff_id) continue;
      state.orders[idx] = {
        ...o,
        assigned_staff_id: d.staffId,
        assigned_staff_name: d.staffName,
        assigned_at: nowIso,
        internal_status: "assigned",
        last_status_updated_at: nowIso,
        updated_at: nowIso,
        version: o.version + 1,
      };
      state.statusHistory.unshift({
        id: newUuid(),
        order_id: o.id,
        changed_by: actorId,
        changed_by_name: actorId ? "Team Lead" : "Auto-Allocator",
        previous_status: "unassigned",
        new_status: "assigned",
        hold_reason_code: null,
        notes: `Balanced auto-allocation to ${d.staffName}`,
        changed_at: nowIso,
      });
    }
    if (decisions.length > 0) {
      state.auditLogs.unshift({
        id: newUuid(),
        actor_id: actorId,
        actor_name: actorId ? "Deepak" : "System Cron",
        action: "auto_allocate_orders",
        entity_type: "orders",
        entity_id: null,
        metadata: { assigned_count: decisions.length },
        created_at: nowIso,
      });
      writeDevState(state);
    }
    return { assignedCount: decisions.length, decisions };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin not configured");
  const { data, error } = await admin.rpc("allocate_orders_transactional", {
    p_actor_id: actorId,
    p_business_date: getIstBusinessDate(),
    p_max_batch: 200,
  });
  if (error) throw new Error(error.message);
  const rows = (data || []) as Array<{
    assigned_order_id: string;
    assigned_staff_id: string;
    order_number: string;
  }>;
  return {
    assignedCount: rows.length,
    decisions: rows.map((r) => ({
      orderId: r.assigned_order_id,
      orderNumber: r.order_number,
      staffId: r.assigned_staff_id,
      staffName: r.assigned_staff_id,
    })),
  };
}

export async function runBulkOrderAction(
  session: SessionContext,
  input: {
    order_ids: string[];
    action: "assign" | "status" | "priority";
    staff_id?: string;
    new_status?: InternalOrderStatus;
    hold_reason_code?: HoldReasonCode | null;
    hold_reason_notes?: string | null;
    priority?: OrderPriority;
  }
): Promise<{ updatedCount: number }> {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can perform bulk order operations");
  }

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const id of input.order_ids) {
      const idx = state.orders.findIndex((o) => o.id === id);
      if (idx === -1) continue;
      const o = state.orders[idx];

      if (input.action === "assign" && input.staff_id) {
        const staff = state.profiles.find((p) => p.id === input.staff_id);
        if (!staff) throw new Error("Target staff not found");
        const prev = o.internal_status;
        state.orders[idx] = {
          ...o,
          assigned_staff_id: staff.id,
          assigned_staff_name: staff.full_name,
          assigned_at: nowIso,
          internal_status: o.internal_status === "unassigned" ? "assigned" : o.internal_status,
          last_status_updated_at: nowIso,
          updated_at: nowIso,
          version: o.version + 1,
        };
        state.statusHistory.unshift({
          id: newUuid(),
          order_id: o.id,
          changed_by: session.user.id,
          changed_by_name: session.user.full_name,
          previous_status: prev,
          new_status: state.orders[idx].internal_status,
          hold_reason_code: null,
          notes: `Assigned to ${staff.full_name}`,
          changed_at: nowIso,
        });
        updatedCount++;
      } else if (input.action === "status" && input.new_status) {
        await updateOrderStatus(session, id, {
          new_status: input.new_status,
          hold_reason_code: input.hold_reason_code,
          hold_reason_notes: input.hold_reason_notes,
          notes: "Bulk status update",
        });
        updatedCount++;
      } else if (input.action === "priority" && input.priority) {
        state.orders[idx] = { ...o, priority: input.priority, updated_at: nowIso };
        updatedCount++;
      }
    }

    if (input.action !== "status") {
      state.auditLogs.unshift({
        id: newUuid(),
        actor_id: session.user.id,
        actor_name: session.user.full_name,
        action: `bulk_${input.action}`,
        entity_type: "orders",
        entity_id: null,
        metadata: { count: updatedCount },
        created_at: nowIso,
      });
      writeDevState(state);
    }
    return { updatedCount };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");

  let updatedCount = 0;
  for (const id of input.order_ids) {
    if (input.action === "assign" && input.staff_id) {
      await supabase
        .from("order_assignments")
        .update({ is_active: false, released_at: new Date().toISOString() })
        .eq("order_id", id)
        .eq("is_active", true);
      await supabase.from("order_assignments").insert({
        order_id: id,
        staff_id: input.staff_id,
        assigned_by: session.user.id,
        assignment_type: "bulk",
        business_date: getIstBusinessDate(),
        is_active: true,
      });
      await supabase
        .from("orders")
        .update({
          assigned_staff_id: input.staff_id,
          assigned_at: new Date().toISOString(),
          internal_status: "assigned",
          last_status_updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      updatedCount++;
    } else if (input.action === "status" && input.new_status) {
      await updateOrderStatus(session, id, {
        new_status: input.new_status,
        hold_reason_code: input.hold_reason_code,
        hold_reason_notes: input.hold_reason_notes,
      });
      updatedCount++;
    } else if (input.action === "priority" && input.priority) {
      await supabase.from("orders").update({ priority: input.priority }).eq("id", id);
      updatedCount++;
    }
  }
  return { updatedCount };
}

export async function confirmAndFulfillShopifyOrder(
  session: SessionContext,
  orderId: string,
  input: {
    tracking_number: string;
    tracking_company: string;
    tracking_url?: string;
    notify_customer: boolean;
  }
): Promise<Order> {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only an authorized Team Lead may trigger Shopify fulfillment");
  }

  const detail = await getOrderDetailForSession(session, orderId);
  if (!detail) throw new Error("Order not found");
  const { order } = detail;

  if (order.internal_status !== "ready_to_dispatch" && order.internal_status !== "completed") {
    throw new Error("Order must be Ready to Dispatch or Completed internally before Shopify fulfillment");
  }

  const shopifyConfig = await getEffectiveShopifyConfig(session.isDevFixture);
  if (shopifyConfig) {
    await createExplicitShopifyFulfillment(shopifyConfig, {
      shopifyOrderId: order.shopify_order_id,
      trackingNumber: input.tracking_number,
      trackingCompany: input.tracking_company,
      trackingUrl: input.tracking_url,
      notifyCustomer: input.notify_customer,
    });
  }

  const nowIso = new Date().toISOString();

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const idx = state.orders.findIndex((o) => o.id === orderId);
    state.orders[idx] = {
      ...state.orders[idx],
      shopify_fulfillment_status: "fulfilled",
      internal_status: "completed",
      completed_at: state.orders[idx].completed_at || nowIso,
      tracking_number: input.tracking_number,
      tracking_company: input.tracking_company,
      tracking_url: input.tracking_url || null,
      dispatch_confirmed_by: session.user.id,
      dispatch_confirmed_at: nowIso,
      updated_at: nowIso,
      items: state.orders[idx].items.map((it) => ({
        ...it,
        fulfilled_quantity: it.quantity,
      })),
    };
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "shopify_explicit_fulfillment",
      entity_type: "orders",
      entity_id: orderId,
      metadata: {
        order_number: order.shopify_order_number,
        tracking_number: input.tracking_number,
        carrier: input.tracking_company,
      },
      created_at: nowIso,
    });
    writeDevState(state);
    return state.orders[idx];
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("orders")
    .update({
      shopify_fulfillment_status: "fulfilled",
      internal_status: "completed",
      completed_at: order.completed_at || nowIso,
      tracking_number: input.tracking_number,
      tracking_company: input.tracking_company,
      tracking_url: input.tracking_url || null,
      dispatch_confirmed_by: session.user.id,
      dispatch_confirmed_at: nowIso,
    })
    .eq("id", orderId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Order;
}

export async function getIntegrationsAndSettings(session: SessionContext): Promise<{
  shopifyStore: ShopifyStore | null;
  syncLogs: SyncLog[];
  webhookEvents: WebhookEvent[];
  recipients: NotificationRecipient[];
  templates: NotificationTemplate[];
  schedules: NotificationSchedule[];
  queue: NotificationQueueItem[];
  escalationRules: EscalationRule[];
  escalationHistory: EscalationHistoryItem[];
  settings: ApplicationSettings;
}> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return {
      shopifyStore: {
        ...state.shopifyStore,
        auto_live_sync: state.shopifyStore.auto_live_sync ?? true,
        sync_interval_seconds: state.shopifyStore.sync_interval_seconds ?? 45,
      },
      syncLogs: state.syncLogs,
      webhookEvents: state.webhookEvents,
      recipients: state.recipients,
      templates: state.templates,
      schedules: state.schedules,
      queue: state.queue,
      escalationRules: state.escalationRules,
      escalationHistory: state.escalationHistory,
      settings: state.settings,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");

  const [
    storeRes,
    syncRes,
    whRes,
    recRes,
    tmplRes,
    schedRes,
    queueRes,
    ruleRes,
    escHistRes,
    appSettingsRes,
  ] = await Promise.all([
    supabase.from("shopify_stores").select("*").eq("is_primary", true).maybeSingle(),
    supabase.from("sync_logs").select("*").order("started_at", { ascending: false }).limit(30),
    supabase.from("webhook_events").select("*").order("received_at", { ascending: false }).limit(40),
    supabase.from("notification_recipients").select("*").order("role_label"),
    supabase.from("notification_templates").select("*").order("template_key"),
    supabase.from("notification_schedules").select("*").order("ist_time"),
    supabase.from("notification_queue").select("*, recipient:notification_recipients(display_name, phone_e164)").order("created_at", { ascending: false }).limit(60),
    supabase.from("escalation_rules").select("*").order("threshold_hours"),
    supabase.from("escalation_history").select("*, rule:escalation_rules(label)").order("triggered_at", { ascending: false }).limit(50),
    supabase.from("application_settings").select("*"),
  ]);

  const mapSetting = <T,>(k: string, fallback: T): T =>
    ((appSettingsRes.data?.find((r) => r.key === k)?.value as T | undefined) ?? fallback);

  const secRow = mapSetting<Record<string, unknown>>("shopify_secrets", {});
  const baseStore = (storeRes.data as ShopifyStore | null) || null;
  const shopifyStore: ShopifyStore | null = baseStore
    ? {
        ...baseStore,
        auth_mode: (secRow.auth_mode as ShopifyStore["auth_mode"]) || "client_credentials",
        has_admin_token: Boolean(secRow.admin_token || process.env.SHOPIFY_ADMIN_API_TOKEN),
        has_client_id: Boolean(secRow.client_id || process.env.SHOPIFY_CLIENT_ID),
        has_client_secret: Boolean(secRow.client_secret || process.env.SHOPIFY_CLIENT_SECRET),
        has_webhook_secret: Boolean(
          secRow.webhook_secret || secRow.client_secret || process.env.SHOPIFY_WEBHOOK_SECRET
        ),
        token_expires_at: (secRow.token_expires_at as string | null) || null,
        auto_live_sync: secRow.auto_live_sync !== false,
        sync_interval_seconds:
          typeof secRow.sync_interval_seconds === "number"
            ? secRow.sync_interval_seconds
            : 45,
      }
    : null;

  return {
    shopifyStore,
    syncLogs: (syncRes.data || []) as SyncLog[],
    webhookEvents: (whRes.data || []) as WebhookEvent[],
    recipients: (recRes.data || []) as NotificationRecipient[],
    templates: (tmplRes.data || []) as NotificationTemplate[],
    schedules: (schedRes.data || []) as NotificationSchedule[],
    queue: (queueRes.data || []).map((q) => {
      const rec = q.recipient as { display_name?: string; phone_e164?: string } | null;
      return {
        ...q,
        recipient_name: rec?.display_name,
        recipient_phone: rec?.phone_e164,
      };
    }) as NotificationQueueItem[],
    escalationRules: (ruleRes.data || []) as EscalationRule[],
    escalationHistory: (escHistRes.data || []).map((e) => ({
      ...e,
      rule_label: (e.rule as { label?: string } | null)?.label,
    })) as EscalationHistoryItem[],
    settings: {
      company_profile: mapSetting("company_profile", {
        company_name: "K. Chinnadurai & Co.",
        desk_name: "KC Order Desk",
        timezone: "Asia/Kolkata",
        currency: "INR",
      }),
      working_calendar: mapSetting("working_calendar", {
        working_days: [1, 2, 3, 4, 5, 6],
        start_ist: "09:00",
        end_ist: "18:30",
        holidays: [],
      }),
      allocation_config: mapSetting("allocation_config", {
        auto_allocate_enabled: true,
        strategy: "balanced_oldest_first",
        carry_forward_enabled: true,
        preserve_incomplete_assignments: true,
        max_batch_size: 200,
      }),
      whatsapp_config: mapSetting("whatsapp_config", {
        dry_run: true,
        api_version: "v21.0",
        max_retries: 4,
      }),
    },
  };
}

async function getEffectiveShopifyConfig(isDev: boolean) {
  if (isDev) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return getShopifyServerConfig({
      shopDomain: state.shopifySecrets.shop_domain || state.shopifyStore.shop_domain,
      adminToken: state.shopifySecrets.admin_token,
      apiVersion: state.shopifySecrets.api_version || state.shopifyStore.api_version,
      webhookSecret: state.shopifySecrets.webhook_secret || state.shopifySecrets.client_secret,
    });
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    ?.from("application_settings")
    .select("value")
    .eq("key", "shopify_secrets")
    .maybeSingle() || { data: null };
  const sec = (data?.value || {}) as {
    auth_mode?: "client_credentials" | "oauth" | "direct_token";
    shop_domain?: string;
    client_id?: string;
    client_secret?: string;
    admin_token?: string;
    refresh_token?: string;
    token_expires_at?: string | null;
    api_version?: string;
    webhook_secret?: string;
  };

  let adminToken = sec.admin_token || process.env.SHOPIFY_ADMIN_API_TOKEN || "";
  const shopDomain = sec.shop_domain || process.env.SHOPIFY_STORE_DOMAIN || "";
  const clientId = sec.client_id || process.env.SHOPIFY_CLIENT_ID || "";
  const clientSecret = sec.client_secret || process.env.SHOPIFY_CLIENT_SECRET || "";
  const expiresAtMs = sec.token_expires_at ? new Date(sec.token_expires_at).getTime() : 0;
  const needsRefresh =
    Boolean(clientId && clientSecret && shopDomain) &&
    (!adminToken || (expiresAtMs > 0 && expiresAtMs - Date.now() < 5 * 60 * 1000));

  if (needsRefresh && admin) {
    try {
      const minted = sec.refresh_token
        ? await refreshShopifyOAuthToken(shopDomain, clientId, clientSecret, sec.refresh_token)
        : await exchangeShopifyClientCredentials(shopDomain, clientId, clientSecret);
      adminToken = minted.access_token;
      await admin.from("application_settings").upsert({
        key: "shopify_secrets",
        value: {
          ...sec,
          shop_domain: shopDomain,
          admin_token: minted.access_token,
          refresh_token: minted.refresh_token || sec.refresh_token || "",
          token_expires_at: minted.expires_at || null,
        },
      });
    } catch {
      // Fall back to existing token if refresh failed temporarily
    }
  }

  return getShopifyServerConfig({
    shopDomain,
    adminToken,
    apiVersion: sec.api_version,
    webhookSecret: sec.webhook_secret || clientSecret,
  });
}

export async function getStoredShopifyOAuthCredentials(isDev: boolean) {
  if (isDev) {
    const { readDevState } = await getDevLib();
    const s = readDevState().shopifySecrets;
    return {
      shop_domain: s.shop_domain,
      client_id: s.client_id || "",
      client_secret: s.client_secret || "",
    };
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    ?.from("application_settings")
    .select("value")
    .eq("key", "shopify_secrets")
    .maybeSingle() || { data: null };
  const sec = (data?.value || {}) as Record<string, string>;
  return {
    shop_domain: sec.shop_domain || process.env.SHOPIFY_STORE_DOMAIN || "",
    client_id: sec.client_id || process.env.SHOPIFY_CLIENT_ID || "",
    client_secret: sec.client_secret || process.env.SHOPIFY_CLIENT_SECRET || "",
  };
}

export async function completeShopifyOAuthCallback(
  session: SessionContext,
  searchParams: URLSearchParams
) {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can install Shopify App");
  }
  const shop = searchParams.get("shop") || "";
  const code = searchParams.get("code") || "";
  if (!shop || !code) throw new Error("Missing shop or code from Shopify OAuth callback");

  const creds = await getStoredShopifyOAuthCredentials(session.isDevFixture);
  if (!creds.client_id || !creds.client_secret) {
    throw new Error("Save your Shopify Client ID and Client Secret before starting OAuth");
  }
  if (!verifyShopifyOAuthHmac(searchParams, creds.client_secret)) {
    throw new Error("Invalid Shopify OAuth HMAC signature");
  }

  const minted = await exchangeShopifyOAuthCode(
    shop,
    creds.client_id,
    creds.client_secret,
    code
  );

  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    state.shopifySecrets = {
      ...state.shopifySecrets,
      auth_mode: "oauth",
      shop_domain: shop,
      admin_token: minted.access_token,
      refresh_token: minted.refresh_token || "",
      token_expires_at: minted.expires_at || null,
    };
    state.shopifyStore = {
      ...state.shopifyStore,
      shop_domain: shop,
      auth_mode: "oauth",
      is_connected: true,
      has_admin_token: true,
      has_client_id: true,
      has_client_secret: true,
      last_health_status: "healthy",
      last_health_check_at: new Date().toISOString(),
      token_expires_at: minted.expires_at || null,
    };
    writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data: existing } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "shopify_secrets")
    .maybeSingle();
  const prev = (existing?.value || {}) as Record<string, unknown>;

  await admin.from("application_settings").upsert({
    key: "shopify_secrets",
    value: {
      ...prev,
      auth_mode: "oauth",
      shop_domain: shop,
      client_id: creds.client_id,
      client_secret: creds.client_secret,
      admin_token: minted.access_token,
      refresh_token: minted.refresh_token || "",
      token_expires_at: minted.expires_at || null,
      webhook_secret: (prev.webhook_secret as string) || creds.client_secret,
    },
    updated_by: session.user.id,
  });

  await admin
    .from("shopify_stores")
    .upsert(
      {
        store_name: "K. Chinnadurai & Co.",
        shop_domain: shop,
        api_version: (prev.api_version as string) || "2026-01",
        is_primary: true,
        is_connected: true,
        last_health_status: "healthy",
        last_health_check_at: new Date().toISOString(),
      },
      { onConflict: "shop_domain" }
    );
}

export async function saveShopifyManualConfig(
  session: SessionContext,
  input: {
    store_name: string;
    shop_domain: string;
    api_version: string;
    auth_mode?: "client_credentials" | "oauth" | "direct_token";
    client_id?: string;
    client_secret?: string;
    admin_token?: string;
    webhook_secret?: string;
    auto_live_sync?: boolean;
    sync_interval_seconds?: number;
  }
) {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can configure Shopify credentials");
  }

  const mode = input.auth_mode || "client_credentials";

  if (mode === "direct_token" && input.admin_token) {
    const cleanToken = input.admin_token.trim();
    if (cleanToken.startsWith("shpss_")) {
      throw new Error(
        "That key starts with 'shpss_' — that is a Client Secret, not an Admin API Access Token. Either switch to the 'Dev App (Auto 24h)' tab and enter both your Client ID + this Client Secret, OR paste an Admin API Access Token that starts with 'shpat_'."
      );
    }
    if (cleanToken.startsWith("shppa_")) {
      throw new Error(
        "That key starts with 'shppa_' (Partner/Storefront token). Direct Token requires an Admin API Access Token starting with 'shpat_'."
      );
    }
  }

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const autoLiveSync =
      input.auto_live_sync !== undefined
        ? input.auto_live_sync
        : state.shopifyStore.auto_live_sync ?? true;
    const syncIntervalSeconds =
      input.sync_interval_seconds !== undefined
        ? input.sync_interval_seconds
        : state.shopifyStore.sync_interval_seconds ?? 45;
    state.shopifySecrets = {
      ...state.shopifySecrets,
      auth_mode: mode,
      shop_domain: input.shop_domain,
      api_version: input.api_version,
      client_id: input.client_id ? input.client_id : state.shopifySecrets.client_id || "",
      client_secret: input.client_secret
        ? input.client_secret
        : state.shopifySecrets.client_secret || "",
      admin_token: input.admin_token ? input.admin_token : state.shopifySecrets.admin_token,
      webhook_secret: input.webhook_secret
        ? input.webhook_secret
        : state.shopifySecrets.webhook_secret,
      auto_live_sync: autoLiveSync,
      sync_interval_seconds: syncIntervalSeconds,
    };
    state.shopifyStore = {
      ...state.shopifyStore,
      store_name: input.store_name,
      shop_domain: input.shop_domain,
      api_version: input.api_version,
      auth_mode: mode,
      auto_live_sync: autoLiveSync,
      sync_interval_seconds: syncIntervalSeconds,
      has_admin_token: Boolean(state.shopifySecrets.admin_token),
      has_client_id: Boolean(state.shopifySecrets.client_id),
      has_client_secret: Boolean(state.shopifySecrets.client_secret),
      has_webhook_secret: Boolean(
        state.shopifySecrets.webhook_secret || state.shopifySecrets.client_secret
      ),
      last_health_status:
        state.shopifySecrets.admin_token ||
        (state.shopifySecrets.client_id && state.shopifySecrets.client_secret)
          ? "configured"
          : "unconfigured",
    };
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "shopify_manual_config_saved",
      entity_type: "shopify_stores",
      entity_id: state.shopifyStore.id,
      metadata: {
        shop_domain: input.shop_domain,
        api_version: input.api_version,
        auth_mode: mode,
        has_token: Boolean(state.shopifySecrets.admin_token),
      },
      created_at: new Date().toISOString(),
    });
    writeDevState(state);
    return state.shopifyStore;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");

  const { data: existing } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "shopify_secrets")
    .maybeSingle();
  const prev = (existing?.value || {}) as Record<string, unknown>;

  const nextClientId = input.client_id || (prev.client_id as string) || "";
  const nextClientSecret = input.client_secret || (prev.client_secret as string) || "";
  let nextAdminToken = input.admin_token || (prev.admin_token as string) || "";
  let tokenExpiresAt: string | null = (prev.token_expires_at as string | null) || null;

  if (mode === "client_credentials" && nextClientId && nextClientSecret && !input.admin_token) {
    const minted = await exchangeShopifyClientCredentials(
      input.shop_domain,
      nextClientId,
      nextClientSecret
    );
    nextAdminToken = minted.access_token;
    tokenExpiresAt = minted.expires_at || null;
  }

  const autoLiveSync =
    input.auto_live_sync !== undefined
      ? input.auto_live_sync
      : prev.auto_live_sync !== false;
  const syncIntervalSeconds =
    input.sync_interval_seconds !== undefined
      ? input.sync_interval_seconds
      : typeof prev.sync_interval_seconds === "number"
        ? prev.sync_interval_seconds
        : 45;

  const nextSecrets = {
    auth_mode: mode,
    shop_domain: input.shop_domain,
    api_version: input.api_version,
    client_id: nextClientId,
    client_secret: nextClientSecret,
    admin_token: nextAdminToken,
    refresh_token: (prev.refresh_token as string) || "",
    token_expires_at: tokenExpiresAt,
    webhook_secret: input.webhook_secret || (prev.webhook_secret as string) || nextClientSecret || "",
    auto_live_sync: autoLiveSync,
    sync_interval_seconds: syncIntervalSeconds,
  };
  await admin.from("application_settings").upsert({
    key: "shopify_secrets",
    value: nextSecrets,
    updated_by: session.user.id,
  });

  const { data: store } = await admin
    .from("shopify_stores")
    .upsert(
      {
        store_name: input.store_name,
        shop_domain: input.shop_domain,
        api_version: input.api_version,
        is_primary: true,
        is_connected: Boolean(nextSecrets.admin_token),
        last_health_status: nextSecrets.admin_token
          ? "configured"
          : nextClientId && nextClientSecret
            ? "awaiting_oauth"
            : "unconfigured",
      },
      { onConflict: "shop_domain" }
    )
    .select("*")
    .single();

  return {
    ...(store as ShopifyStore),
    auth_mode: mode,
    has_admin_token: Boolean(nextSecrets.admin_token),
    has_client_id: Boolean(nextSecrets.client_id),
    has_client_secret: Boolean(nextSecrets.client_secret),
    has_webhook_secret: Boolean(nextSecrets.webhook_secret),
    token_expires_at: tokenExpiresAt,
    auto_live_sync: autoLiveSync,
    sync_interval_seconds: syncIntervalSeconds,
  };
}

export async function runShopifySync(
  actorId: string | null,
  syncType: "initial" | "incremental" | "manual" | "webhook_recovery",
  isDev: boolean
): Promise<{ fetched: number; upserted: number; mode: "live" | "unconfigured"; message: string }> {
  const config = await getEffectiveShopifyConfig(isDev);

  if (isDev) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const nowIso = new Date().toISOString();

    if (!config) {
      state.syncLogs.unshift({
        id: newUuid(),
        store_id: state.shopifyStore.id,
        sync_type: syncType,
        status: "failed",
        orders_fetched: 0,
        orders_upserted: 0,
        cursor_before: state.shopifyStore.last_order_cursor,
        cursor_after: state.shopifyStore.last_order_cursor,
        error_details: { note: "Store domain or Admin API token not configured" },
        triggered_by: actorId,
        started_at: nowIso,
        finished_at: nowIso,
      });
      state.shopifyStore.last_health_check_at = nowIso;
      writeDevState(state);
      return {
        fetched: 0,
        upserted: 0,
        mode: "unconfigured",
        message: "Enter your Shopify store domain and Admin API access token first.",
      };
    }

    // Live Shopify GraphQL Admin API sync into state
    // When syncType is "initial", pull ALL previous orders from oldest to newest
    let cursor: string | null = syncType === "initial" ? null : state.shopifyStore.last_order_cursor;
    let hasNext = true;
    let fetched = 0;
    let upserted = 0;
    const updatedSinceIso =
      syncType === "incremental" && state.shopifyStore.last_sync_at
        ? state.shopifyStore.last_sync_at
        : null;

    while (hasNext) {
      const page = await fetchShopifyOrdersPage(config, { after: cursor, updatedSinceIso, first: 50 });
      for (const edge of page.edges) {
        fetched++;
        const normalized = normalizeShopifyGraphqlOrder(edge.node, state.shopifyStore.id);
        const existingIdx = state.orders.findIndex(
          (o) => o.shopify_order_id === normalized.shopify_order_id
        );
        if (existingIdx >= 0) {
          const prev = state.orders[existingIdx];
          state.orders[existingIdx] = {
            ...prev,
            ...normalized,
            id: prev.id,
            internal_status: prev.internal_status,
            assigned_staff_id: prev.assigned_staff_id,
            assigned_staff_name: prev.assigned_staff_name,
            updated_at: nowIso,
          };
        } else {
          const id = newUuid();
          state.orders.unshift({
            ...normalized,
            id,
            internal_status: normalized.shopify_fulfillment_status === "fulfilled" ? "completed" : "unassigned",
            priority: "normal",
            assigned_staff_id: null,
            assigned_staff_name: null,
            assigned_at: null,
            last_status_updated_at: nowIso,
            completed_at: normalized.shopify_fulfillment_status === "fulfilled" ? normalized.shopify_created_at : null,
            hold_reason_code: null,
            hold_reason_notes: null,
            carried_forward_count: 0,
            dispatch_confirmed_by: null,
            dispatch_confirmed_at: null,
            version: 1,
            created_at: nowIso,
            updated_at: nowIso,
            items: normalized.items.map((it) => ({ ...it, order_id: id })),
          });
        }
        upserted++;
      }
      cursor = page.pageInfo.endCursor;
      hasNext = page.pageInfo.hasNextPage;
    }

    state.orders.sort(
      (a, b) =>
        new Date(b.shopify_created_at).getTime() - new Date(a.shopify_created_at).getTime()
    );

    state.shopifyStore.is_connected = true;
    state.shopifyStore.last_sync_at = nowIso;
    state.shopifyStore.last_order_cursor = cursor;
    state.shopifyStore.last_health_status = "healthy";
    state.syncLogs.unshift({
      id: newUuid(),
      store_id: state.shopifyStore.id,
      sync_type: syncType,
      status: "completed",
      orders_fetched: fetched,
      orders_upserted: upserted,
      cursor_before: null,
      cursor_after: cursor,
      error_details: null,
      triggered_by: actorId,
      started_at: nowIso,
      finished_at: new Date().toISOString(),
    });
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: actorId,
      actor_name: actorId ? "Deepak" : "System Cron",
      action: `shopify_${syncType}_sync`,
      entity_type: "shopify_stores",
      entity_id: state.shopifyStore.id,
      metadata: { orders_fetched: fetched, orders_upserted: upserted },
      created_at: new Date().toISOString(),
    });
    writeDevState(state);
    return { fetched, upserted, mode: "live", message: `Synced ${upserted} orders from Shopify.` };
  }

  // Production Supabase mode
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  if (!config) {
    await admin.from("sync_logs").insert({
      sync_type: syncType,
      status: "failed",
      error_details: { message: "SHOPIFY_ADMIN_API_TOKEN missing" },
      triggered_by: actorId,
      finished_at: new Date().toISOString(),
    });
    return {
      fetched: 0,
      upserted: 0,
      mode: "unconfigured",
      message: "Shopify API credentials not configured.",
    };
  }

  const { data: store } = await admin
    .from("shopify_stores")
    .select("*")
    .eq("is_primary", true)
    .maybeSingle();

  let cursor: string | null = syncType === "initial" ? null : store?.last_order_cursor || null;
  let hasNext = true;
  let fetched = 0;
  let upserted = 0;

  while (hasNext) {
    const page = await fetchShopifyOrdersPage(config, {
      after: cursor,
      updatedSinceIso: syncType === "incremental" ? store?.last_sync_at : null,
      first: 50,
    });
    for (const edge of page.edges) {
      fetched++;
      const normalized = normalizeShopifyGraphqlOrder(edge.node, store?.id || null);
      const { items, ...orderFields } = normalized;
      const { data: upsertedOrder } = await admin
        .from("orders")
        .upsert(orderFields, { onConflict: "shopify_order_id" })
        .select("id")
        .single();
      if (upsertedOrder?.id && items.length > 0) {
        await admin.from("order_items").upsert(
          items.map((it) => ({
            order_id: upsertedOrder.id,
            shopify_line_item_id: it.shopify_line_item_id,
            product_title: it.product_title,
            variant_title: it.variant_title,
            sku: it.sku,
            quantity: it.quantity,
            fulfilled_quantity: it.fulfilled_quantity,
            unit_price: it.unit_price,
            image_url: it.image_url,
          })),
          { onConflict: "order_id,shopify_line_item_id" }
        );
      }
      upserted++;
    }
    cursor = page.pageInfo.endCursor;
    hasNext = page.pageInfo.hasNextPage;
  }

  await admin.from("sync_logs").insert({
    store_id: store?.id || null,
    sync_type: syncType,
    status: "completed",
    orders_fetched: fetched,
    orders_upserted: upserted,
    cursor_after: cursor,
    triggered_by: actorId,
    finished_at: new Date().toISOString(),
  });

  if (store?.id) {
    await admin
      .from("shopify_stores")
      .update({
        is_connected: true,
        last_sync_at: new Date().toISOString(),
        last_order_cursor: cursor,
        last_health_status: "healthy",
      })
      .eq("id", store.id);
  }

  return { fetched, upserted, mode: "live", message: `Synced ${upserted} orders from Shopify.` };
}

export async function testShopifyConnectionAction(session: SessionContext) {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can test Shopify credentials");
  }
  const config = await getEffectiveShopifyConfig(session.isDevFixture);
  if (!config) {
    return {
      connected: false,
      message: "Enter your MyShopify domain and App Client ID/Secret (or Admin token) first.",
    };
  }
  const shop = await testShopifyConnection(config);
  const nowIso = new Date().toISOString();
  if (!session.isDevFixture) {
    const admin = createSupabaseAdminClient();
    await admin
      ?.from("shopify_stores")
      .update({
        is_connected: true,
        last_health_status: "healthy",
        last_health_check_at: nowIso,
      })
      .eq("shop_domain", config.shopDomain);
  }
  return {
    connected: true,
    shop,
    message: `Connected to ${shop.name} (${shop.primaryDomain.host})`,
  };
}

export async function saveWhatsAppManualConfig(
  session: SessionContext,
  input: {
    phone_number_id: string;
    business_account_id?: string;
    api_version: string;
    access_token?: string;
    verify_token?: string;
    app_secret?: string;
    dry_run?: boolean;
  }
) {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can configure WhatsApp Cloud API credentials");
  }

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    state.whatsappSecrets = {
      phone_number_id: input.phone_number_id,
      business_account_id: input.business_account_id ?? state.whatsappSecrets.business_account_id,
      access_token: input.access_token ? input.access_token : state.whatsappSecrets.access_token,
      verify_token: input.verify_token ? input.verify_token : state.whatsappSecrets.verify_token,
      app_secret: input.app_secret ? input.app_secret : state.whatsappSecrets.app_secret,
    };
    state.settings.whatsapp_config = {
      ...state.settings.whatsapp_config,
      api_version: input.api_version,
      dry_run: input.dry_run ?? state.settings.whatsapp_config.dry_run,
      phone_number_id: state.whatsappSecrets.phone_number_id,
      business_account_id: state.whatsappSecrets.business_account_id,
      has_access_token: Boolean(state.whatsappSecrets.access_token),
      has_app_secret: Boolean(state.whatsappSecrets.app_secret),
      has_verify_token: Boolean(state.whatsappSecrets.verify_token),
    };
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "whatsapp_manual_config_saved",
      entity_type: "application_settings",
      entity_id: "whatsapp_config",
      metadata: {
        phone_number_id: input.phone_number_id,
        api_version: input.api_version,
        dry_run: state.settings.whatsapp_config.dry_run,
      },
      created_at: new Date().toISOString(),
    });
    writeDevState(state);
    return state.settings.whatsapp_config;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data: existing } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "whatsapp_secrets")
    .maybeSingle();

  const prevSecrets = (existing?.value || {}) as Record<string, string>;
  const nextSecrets = {
    phone_number_id: input.phone_number_id,
    business_account_id: input.business_account_id ?? prevSecrets.business_account_id ?? "",
    access_token: input.access_token || prevSecrets.access_token || "",
    verify_token: input.verify_token || prevSecrets.verify_token || "",
    app_secret: input.app_secret || prevSecrets.app_secret || "",
  };
  await admin.from("application_settings").upsert({
    key: "whatsapp_secrets",
    value: nextSecrets,
    updated_by: session.user.id,
  });

  const publicConfig = {
    dry_run: input.dry_run ?? true,
    api_version: input.api_version,
    max_retries: 4,
    phone_number_id: nextSecrets.phone_number_id,
    business_account_id: nextSecrets.business_account_id,
    has_access_token: Boolean(nextSecrets.access_token),
    has_app_secret: Boolean(nextSecrets.app_secret),
    has_verify_token: Boolean(nextSecrets.verify_token),
  };
  await admin.from("application_settings").upsert({
    key: "whatsapp_config",
    value: publicConfig,
    updated_by: session.user.id,
  });
  return publicConfig;
}

export async function testWhatsAppConnectionAction(session: SessionContext) {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can test WhatsApp Cloud API");
  }
  let overrides: Parameters<typeof getWhatsAppServerConfig>[0] = {};
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    overrides = {
      ...state.whatsappSecrets,
      api_version: state.settings.whatsapp_config.api_version,
      dry_run: false,
    };
  } else {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      ?.from("application_settings")
      .select("key, value")
      .in("key", ["whatsapp_secrets", "whatsapp_config"]) || { data: [] };
    const sec = data?.find((r) => r.key === "whatsapp_secrets")?.value as Record<string, string> | undefined;
    const cfg = data?.find((r) => r.key === "whatsapp_config")?.value as { api_version?: string } | undefined;
    overrides = { ...sec, api_version: cfg?.api_version, dry_run: false };
  }
  const config = getWhatsAppServerConfig(overrides);
  if (!config) {
    return {
      connected: false,
      message: "WhatsApp Phone Number ID and Permanent Access Token are required.",
    };
  }
  return await testWhatsAppConnection(config);
}

export async function sendWhatsAppReportOrTest(params: {
  session: SessionContext;
  reportType:
    | "morning_management_report"
    | "staff_allocation_report"
    | "staff_pending_reminder"
    | "midday_management_report"
    | "daily_closing_report"
    | "weekly_management_report"
    | "test_message"
    | "manual_message";
  recipientId?: string;
  customPhoneE164?: string;
  customMessage?: string;
  forceDryRun?: boolean;
}) {
  const { session, reportType, recipientId, customPhoneE164, customMessage, forceDryRun } = params;
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can send manual WhatsApp messages or reports");
  }

  let secretOverrides: Parameters<typeof getWhatsAppServerConfig>[0] = {};
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const st = readDevState();
    secretOverrides = {
      ...st.whatsappSecrets,
      api_version: st.settings.whatsapp_config.api_version,
      dry_run: forceDryRun ?? st.settings.whatsapp_config.dry_run,
    };
  }

  const waConfig = getWhatsAppServerConfig(secretOverrides);
  if (!waConfig) {
    throw new Error("WhatsApp Cloud API credentials are not configured");
  }

  const metrics = await getDashboardDataForSession(session);
  const integrations = await getIntegrationsAndSettings(session);
  const orders = await listOrdersForSession(session);
  const { staffMembers } = await listTeamProfiles(session);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  let targets = integrations.recipients.filter((r) => r.is_active && r.opted_in);
  if (customPhoneE164) {
    targets = [
      {
        id: integrations.recipients[0]?.id || "custom-manual",
        profile_id: null,
        role_label: "Manual Recipient",
        display_name: `Manual (${customPhoneE164})`,
        phone_e164: customPhoneE164,
        opted_in: true,
        opted_in_at: new Date().toISOString(),
        receives_management_reports: false,
        receives_staff_reminders: false,
        receives_escalations: false,
        is_active: true,
      },
    ];
  } else if (recipientId) {
    targets = targets.filter((r) => r.id === recipientId);
  } else if (
    reportType === "morning_management_report" ||
    reportType === "midday_management_report" ||
    reportType === "daily_closing_report" ||
    reportType === "weekly_management_report"
  ) {
    targets = targets.filter((r) => r.receives_management_reports);
  } else if (
    reportType === "staff_allocation_report" ||
    reportType === "staff_pending_reminder"
  ) {
    targets = targets.filter((r) => r.receives_staff_reminders);
  }

  const dryRun = forceDryRun ?? integrations.settings.whatsapp_config.dry_run;
  const results: NotificationQueueItem[] = [];

  for (const rec of targets) {
    let text = "";
    if (reportType === "manual_message" && customMessage) {
      text = customMessage;
    } else if (reportType === "test_message") {
      text = `KC ORDER DESK — TEST DISPATCH\nRecipient: ${rec.display_name} (${rec.role_label})\nTimestamp (IST): ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}\nStatus: Verified.`;
    } else if (reportType === "morning_management_report") {
      text = buildMorningManagementReportText(metrics);
    } else if (reportType === "midday_management_report") {
      text = buildDailyClosingReportText(metrics, {
        slotTitle: "KC ORDER DESK — MIDDAY PERFORMANCE REPORT",
      });
    } else if (reportType === "daily_closing_report") {
      text = buildDailyClosingReportText(metrics);
    } else if (reportType === "weekly_management_report") {
      text = buildDailyClosingReportText(metrics, {
        slotTitle: "KC ORDER DESK — WEEKLY MANAGEMENT REPORT",
      });
    } else {
      const staff = staffMembers.find((s) => s.id === rec.profile_id);
      if (staff) {
        text = buildStaffReportText({
          staff,
          orders,
          mode: reportType === "staff_allocation_report" ? "allocation" : "reminder",
          dashboardUrl: appUrl,
        });
      } else {
        text = customMessage || buildDailyClosingReportText(metrics);
      }
    }

    const sendRes = await dispatchWhatsAppMessage(waConfig, {
      toE164: rec.phone_e164,
      renderedText: text,
      forceDryRun: dryRun,
    });

    const item: NotificationQueueItem = {
      id: crypto.randomUUID(),
      idempotency_key: `manual:${reportType}:${rec.id}:${Date.now()}`,
      recipient_id: rec.id,
      recipient_name: rec.display_name,
      recipient_phone: rec.phone_e164,
      template_id: null,
      report_type: reportType,
      payload: { manual: true, triggered_by: session.user.id },
      rendered_text: text,
      status: sendRes.ok ? (sendRes.dryRun ? "dry_run" : "sent") : "failed",
      attempts: 1,
      max_attempts: 4,
      next_retry_at: new Date().toISOString(),
      scheduled_for: new Date().toISOString(),
      sent_at: sendRes.ok ? new Date().toISOString() : null,
      meta_message_id: sendRes.metaMessageId,
      last_error: sendRes.error || null,
      created_at: new Date().toISOString(),
    };

    if (session.isDevFixture) {
      const { readDevState, writeDevState, newUuid } = await getDevLib();
      const state = readDevState();
      state.queue.unshift(item);
      state.auditLogs.unshift({
        id: newUuid(),
        actor_id: session.user.id,
        actor_name: session.user.full_name,
        action: "whatsapp_manual_dispatch",
        entity_type: "notification_queue",
        entity_id: item.id,
        metadata: { report_type: reportType, recipient: rec.display_name, status: item.status },
        created_at: item.created_at,
      });
      writeDevState(state);
    } else {
      const admin = createSupabaseAdminClient();
      if (admin) {
        await admin.from("notification_queue").insert({
          idempotency_key: item.idempotency_key,
          recipient_id: item.recipient_id,
          report_type: item.report_type,
          payload: item.payload,
          rendered_text: item.rendered_text,
          status: item.status,
          attempts: item.attempts,
          sent_at: item.sent_at,
          meta_message_id: item.meta_message_id,
          last_error: item.last_error,
        });
      }
    }

    results.push(item);
  }

  return results;
}

export async function runOperationalCronTick(isDev: boolean): Promise<{
  istTime: string;
  istDate: string;
  workingDay: boolean;
  allocatedCount: number;
  escalationsTriggered: number;
  schedulesDispatched: string[];
  shopifySynced?: number;
}> {
  const now = new Date();
  const istTime = getIstTimeHHMM(now);
  const istDate = getIstBusinessDate(now);

  if (isDev) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const cal = state.settings.working_calendar;
    const workingDay = isWorkingDayIst(now, cal.working_days, cal.holidays);

    let allocatedCount = 0;
    if (workingDay && state.settings.allocation_config.auto_allocate_enabled) {
      const alloc = await runAutoAllocation(null, true);
      allocatedCount = alloc.assignedCount;
    }

    const refreshed = readDevState();
    const escalations = evaluateEscalationRules({
      orders: refreshed.orders,
      staff: refreshed.staffMembers,
      rules: refreshed.escalationRules,
      recentHistory: refreshed.escalationHistory,
      now,
    });

    for (const esc of escalations) {
      if (
        refreshed.escalationHistory.some(
          (h) => h.idempotency_key === esc.idempotency_key
        )
      ) {
        continue;
      }
      refreshed.escalationHistory.unshift({
        id: newUuid(),
        idempotency_key: esc.idempotency_key,
        rule_id: esc.rule_id,
        rule_label: esc.rule_label,
        order_id: esc.order_id,
        order_number: esc.order_number,
        staff_id: esc.staff_id,
        staff_name:
          refreshed.profiles.find((p) => p.id === esc.staff_id)?.full_name || null,
        notified_roles: esc.notified_roles,
        summary: esc.summary,
        triggered_at: now.toISOString(),
        resolved_at: null,
      });
    }

    const schedulesDispatched: string[] = [];
    if (workingDay) {
      for (const sched of refreshed.schedules) {
        if (!sched.is_enabled) continue;
        const schedHHMM = sched.ist_time.slice(0, 5);
        if (istTime >= schedHHMM && sched.last_run_business_date !== istDate) {
          sched.last_run_at = now.toISOString();
          sched.last_run_business_date = istDate;
          sched.last_run_status = "dispatched";
          schedulesDispatched.push(sched.schedule_key);
        }
      }
    }

    writeDevState(refreshed);
    let shopifySynced = 0;
    try {
      const liveRes = await runShopifyLiveSyncIfDue(null, true, false);
      shopifySynced = liveRes.upserted;
    } catch {
      shopifySynced = 0;
    }
    return {
      istTime,
      istDate,
      workingDay,
      allocatedCount,
      escalationsTriggered: escalations.length,
      schedulesDispatched,
      shopifySynced,
    };
  }

  let shopifySynced = 0;
  try {
    const liveRes = await runShopifyLiveSyncIfDue(null, false, false);
    shopifySynced = liveRes.upserted;
  } catch {
    shopifySynced = 0;
  }

  return {
    istTime,
    istDate,
    workingDay: true,
    allocatedCount: 0,
    escalationsTriggered: 0,
    schedulesDispatched: [],
    shopifySynced,
  };
}

// =============================================================================
// TEAM & CREATIVE HUB: TASKS, ATTENDANCE, CONTENT STUDIO & TEAM CHAT
// =============================================================================

export async function listTeamTasks(session: SessionContext): Promise<{
  tasks: TeamTask[];
  updates: TaskUpdateItem[];
}> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const profMap = new Map(state.profiles.map((p) => [p.id, p]));
    const tasks = state.teamTasks.map((t) => ({
      ...t,
      assigned_to_name: profMap.get(t.assigned_to)?.full_name || "Teammate",
      assigned_to_title: profMap.get(t.assigned_to)?.job_title || "",
      assigned_by_name: t.assigned_by ? profMap.get(t.assigned_by)?.full_name || "Manager" : "System",
      update_requested_by_name: t.update_requested_by
        ? profMap.get(t.update_requested_by)?.full_name || "Manager"
        : null,
    }));
    const updates = state.taskUpdates.map((u) => ({
      ...u,
      author_name: profMap.get(u.author_id)?.full_name || "Teammate",
    }));
    return { tasks, updates };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { tasks: [], updates: [] };
  const [{ data: tasks }, { data: updates }, { data: profiles }] = await Promise.all([
    supabase.from("team_tasks").select("*").order("created_at", { ascending: false }),
    supabase.from("task_updates").select("*").order("created_at", { ascending: false }).limit(150),
    supabase.from("profiles").select("id, full_name, job_title"),
  ]);
  const profMap = new Map((profiles || []).map((p) => [p.id, p]));
  return {
    tasks: (tasks || []).map((t) => ({
      ...t,
      assigned_to_name: profMap.get(t.assigned_to)?.full_name || "Teammate",
      assigned_to_title: profMap.get(t.assigned_to)?.job_title || "",
      assigned_by_name: t.assigned_by ? profMap.get(t.assigned_by)?.full_name || "Manager" : "System",
    })) as TeamTask[],
    updates: (updates || []).map((u) => ({
      ...u,
      author_name: profMap.get(u.author_id)?.full_name || "Teammate",
    })) as TaskUpdateItem[],
  };
}

export async function createTeamTask(
  session: SessionContext,
  input: {
    title: string;
    description?: string | null;
    category: TaskCategory;
    priority: OrderPriority;
    assigned_to: string;
    due_at?: string | null;
    reference_url?: string | null;
  }
): Promise<TeamTask> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const assignee = state.profiles.find((p) => p.id === input.assigned_to);
    if (!assignee) throw new Error("Assignee not found");
    const task: TeamTask = {
      id: newUuid(),
      title: input.title,
      description: input.description ?? null,
      category: input.category,
      priority: input.priority,
      status: "todo",
      assigned_to: input.assigned_to,
      assigned_to_name: assignee.full_name,
      assigned_to_title: assignee.job_title,
      assigned_by: session.user.id,
      assigned_by_name: session.user.full_name,
      due_at: input.due_at ?? null,
      reference_url: input.reference_url ?? null,
      update_requested: false,
      update_request_note: null,
      update_requested_by: null,
      update_requested_by_name: null,
      update_requested_at: null,
      last_update_at: null,
      completed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.teamTasks.unshift(task);
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "team_task_assigned",
      entity_type: "team_tasks",
      entity_id: task.id,
      metadata: { title: task.title, assigned_to: assignee.full_name },
      created_at: nowIso,
    });
    writeDevState(state);
    return task;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("team_tasks")
    .insert({ ...input, assigned_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as TeamTask;
}

export async function updateTeamTaskAction(
  session: SessionContext,
  taskId: string,
  input: {
    action: "update_status" | "ask_update" | "submit_update";
    status?: TaskStatus;
    message?: string;
    deliverable_url?: string | null;
  }
): Promise<TeamTask> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const idx = state.teamTasks.findIndex((t) => t.id === taskId);
    if (idx === -1) throw new Error("Task not found");
    const task = state.teamTasks[idx];

    if (input.action === "ask_update") {
      task.update_requested = true;
      task.update_request_note = input.message || "Please share current status update";
      task.update_requested_by = session.user.id;
      task.update_requested_by_name = session.user.full_name;
      task.update_requested_at = nowIso;
      task.updated_at = nowIso;
      state.taskUpdates.unshift({
        id: newUuid(),
        task_id: taskId,
        author_id: session.user.id,
        author_name: session.user.full_name,
        kind: "update_request",
        message: task.update_request_note,
        deliverable_url: null,
        created_at: nowIso,
      });
    } else if (input.action === "submit_update") {
      if (input.status) task.status = input.status;
      task.update_requested = false;
      task.last_update_at = nowIso;
      task.completed_at = task.status === "completed" ? task.completed_at || nowIso : null;
      task.updated_at = nowIso;
      state.taskUpdates.unshift({
        id: newUuid(),
        task_id: taskId,
        author_id: session.user.id,
        author_name: session.user.full_name,
        kind: "progress_update",
        message: input.message || `Updated status to ${task.status.replace(/_/g, " ")}`,
        deliverable_url: input.deliverable_url ?? null,
        created_at: nowIso,
      });
    } else if (input.status) {
      const prev = task.status;
      task.status = input.status;
      task.last_update_at = nowIso;
      task.completed_at = input.status === "completed" ? task.completed_at || nowIso : null;
      task.updated_at = nowIso;
      state.taskUpdates.unshift({
        id: newUuid(),
        task_id: taskId,
        author_id: session.user.id,
        author_name: session.user.full_name,
        kind: "status_change",
        message: input.message || `${prev.replace(/_/g, " ")} → ${input.status.replace(/_/g, " ")}`,
        deliverable_url: input.deliverable_url ?? null,
        created_at: nowIso,
      });
    }

    state.teamTasks[idx] = task;
    writeDevState(state);
    return task;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const patch: Record<string, unknown> = {};
  if (input.action === "ask_update") {
    patch.update_requested = true;
    patch.update_request_note = input.message || "Please share current status update";
    patch.update_requested_by = session.user.id;
    patch.update_requested_at = nowIso;
  } else {
    if (input.status) {
      patch.status = input.status;
      if (input.status === "completed") patch.completed_at = nowIso;
    }
    if (input.action === "submit_update") {
      patch.update_requested = false;
    }
    patch.last_update_at = nowIso;
  }
  const { data, error } = await supabase
    .from("team_tasks")
    .update(patch)
    .eq("id", taskId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("task_updates").insert({
    task_id: taskId,
    author_id: session.user.id,
    kind:
      input.action === "ask_update"
        ? "update_request"
        : input.action === "submit_update"
          ? "progress_update"
          : "status_change",
    message: input.message || `Status updated`,
    deliverable_url: input.deliverable_url ?? null,
  });

  return data as TeamTask;
}

export async function recordAttendanceClockIn(userId: string, isDev: boolean, note?: string) {
  const todayIst = getIstBusinessDate();
  const nowIso = new Date().toISOString();
  if (isDev) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const existingOpen = state.attendanceSessions.find(
      (a) => a.user_id === userId && a.business_date === todayIst && !a.logout_at
    );
    if (existingOpen) return existingOpen;
    const entry: AttendanceSession = {
      id: newUuid(),
      user_id: userId,
      business_date: todayIst,
      login_at: nowIso,
      logout_at: null,
      duration_minutes: null,
      notes: note || null,
    };
    state.attendanceSessions.unshift(entry);
    writeDevState(state);
    return entry;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data: open } = await admin
    .from("attendance_sessions")
    .select("*")
    .eq("user_id", userId)
    .eq("business_date", todayIst)
    .is("logout_at", null)
    .maybeSingle();
  if (open) return open as AttendanceSession;
  const { data } = await admin
    .from("attendance_sessions")
    .insert({ user_id: userId, business_date: todayIst, login_at: nowIso, notes: note || null })
    .select("*")
    .single();
  return data as AttendanceSession;
}

export async function recordAttendanceClockOut(userId: string, isDev: boolean, note?: string) {
  const nowIso = new Date().toISOString();
  if (isDev) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const open = state.attendanceSessions.find(
      (a) => a.user_id === userId && !a.logout_at
    );
    if (!open) return null;
    open.logout_at = nowIso;
    open.duration_minutes = Math.max(
      1,
      Math.round((new Date(nowIso).getTime() - new Date(open.login_at).getTime()) / 60000)
    );
    if (note) open.notes = note;
    writeDevState(state);
    return open;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data: open } = await admin
    .from("attendance_sessions")
    .select("*")
    .eq("user_id", userId)
    .is("logout_at", null)
    .order("login_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!open) return null;
  const durationMinutes = Math.max(
    1,
    Math.round((new Date(nowIso).getTime() - new Date(open.login_at).getTime()) / 60000)
  );
  const { data } = await admin
    .from("attendance_sessions")
    .update({ logout_at: nowIso, duration_minutes: durationMinutes, notes: note ?? open.notes })
    .eq("id", open.id)
    .select("*")
    .single();
  return data as AttendanceSession;
}

export async function listAttendanceSessions(
  session: SessionContext,
  businessDate?: string
): Promise<{ sessions: AttendanceSession[]; profiles: Profile[] }> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const profMap = new Map(state.profiles.map((p) => [p.id, p]));
    const filtered = businessDate
      ? state.attendanceSessions.filter((a) => a.business_date === businessDate)
      : state.attendanceSessions;
    return {
      profiles: state.profiles,
      sessions: filtered.map((a) => ({
        ...a,
        user_name: profMap.get(a.user_id)?.full_name || "Teammate",
        job_title: profMap.get(a.user_id)?.job_title || "",
        role_id: profMap.get(a.user_id)?.role_id,
      })),
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { sessions: [], profiles: [] };
  let q = supabase.from("attendance_sessions").select("*").order("login_at", { ascending: false }).limit(200);
  if (businessDate) q = q.eq("business_date", businessDate);
  const [{ data: sessions }, { data: profiles }] = await Promise.all([
    q,
    supabase.from("profiles").select("*").order("created_at"),
  ]);
  const profMap = new Map((profiles || []).map((p) => [p.id, p as Profile]));
  return {
    profiles: (profiles || []) as Profile[],
    sessions: (sessions || []).map((a) => ({
      ...a,
      user_name: profMap.get(a.user_id)?.full_name || "Teammate",
      job_title: profMap.get(a.user_id)?.job_title || "",
      role_id: profMap.get(a.user_id)?.role_id,
    })) as AttendanceSession[],
  };
}

export async function listContentStudio(session: SessionContext): Promise<{
  ideas: ContentIdea[];
  comments: ContentComment[];
}> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const profMap = new Map(state.profiles.map((p) => [p.id, p]));
    return {
      ideas: state.contentIdeas.map((i) => ({
        ...i,
        shoot_owner_name: i.shoot_owner_id ? profMap.get(i.shoot_owner_id)?.full_name || null : null,
        edit_owner_name: i.edit_owner_id ? profMap.get(i.edit_owner_id)?.full_name || null : null,
        created_by_name: profMap.get(i.created_by)?.full_name || "Teammate",
      })),
      comments: state.contentComments.map((c) => ({
        ...c,
        author_name: profMap.get(c.author_id)?.full_name || "Teammate",
        author_title: profMap.get(c.author_id)?.job_title || "",
      })),
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ideas: [], comments: [] };
  const [{ data: ideas }, { data: comments }, { data: profiles }] = await Promise.all([
    supabase.from("content_ideas").select("*").order("created_at", { ascending: false }),
    supabase.from("content_comments").select("*").order("created_at", { ascending: true }),
    supabase.from("profiles").select("id, full_name, job_title"),
  ]);
  const profMap = new Map((profiles || []).map((p) => [p.id, p]));
  return {
    ideas: (ideas || []).map((i) => ({
      ...i,
      shoot_owner_name: i.shoot_owner_id ? profMap.get(i.shoot_owner_id)?.full_name || null : null,
      edit_owner_name: i.edit_owner_id ? profMap.get(i.edit_owner_id)?.full_name || null : null,
      created_by_name: profMap.get(i.created_by)?.full_name || "Teammate",
    })) as ContentIdea[],
    comments: (comments || []).map((c) => ({
      ...c,
      author_name: profMap.get(c.author_id)?.full_name || "Teammate",
      author_title: profMap.get(c.author_id)?.job_title || "",
    })) as ContentComment[],
  };
}

export async function createContentIdea(
  session: SessionContext,
  input: {
    title: string;
    format: string;
    platform: string;
    brief: string;
    reference_links: ContentReferenceLink[];
    shoot_owner_id?: string | null;
    edit_owner_id?: string | null;
    target_publish_date?: string | null;
  }
): Promise<ContentIdea> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const idea: ContentIdea = {
      id: newUuid(),
      title: input.title,
      format: input.format,
      platform: input.platform,
      stage: "idea",
      brief: input.brief,
      reference_links: input.reference_links,
      shoot_owner_id: input.shoot_owner_id ?? null,
      edit_owner_id: input.edit_owner_id ?? null,
      manager_id: null,
      created_by: session.user.id,
      created_by_name: session.user.full_name,
      target_publish_date: input.target_publish_date ?? null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.contentIdeas.unshift(idea);
    writeDevState(state);
    return idea;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("content_ideas")
    .insert({ ...input, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ContentIdea;
}

export async function updateContentIdeaStage(
  session: SessionContext,
  ideaId: string,
  patch: {
    stage?: ContentStage;
    shoot_owner_id?: string | null;
    edit_owner_id?: string | null;
  }
) {
  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const idx = state.contentIdeas.findIndex((i) => i.id === ideaId);
    if (idx === -1) throw new Error("Content idea not found");
    state.contentIdeas[idx] = {
      ...state.contentIdeas[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    writeDevState(state);
    return state.contentIdeas[idx];
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("content_ideas")
    .update(patch)
    .eq("id", ideaId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ContentIdea;
}

export async function addContentComment(
  session: SessionContext,
  ideaId: string,
  body: string,
  referenceUrl?: string | null
): Promise<ContentComment> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const comment: ContentComment = {
      id: newUuid(),
      idea_id: ideaId,
      author_id: session.user.id,
      author_name: session.user.full_name,
      author_title: session.user.job_title,
      body,
      reference_url: referenceUrl ?? null,
      created_at: nowIso,
    };
    state.contentComments.push(comment);
    writeDevState(state);
    return comment;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("content_comments")
    .insert({ idea_id: ideaId, author_id: session.user.id, body, reference_url: referenceUrl ?? null })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...data, author_name: session.user.full_name } as ContentComment;
}

interface ChatMessageMeta {
  edited_at?: string | null;
  is_pinned?: boolean;
  reply_to?: { id: string; sender_name: string; body: string } | null;
  reactions?: Record<string, string[]>;
  attachment?: { name: string; type: string; data_url: string } | null;
}

export interface ChatSidebarMetadata {
  unreadByChannel: Record<string, number>;
  onlineUserIds: string[];
  peerReadAt: Record<string, string>;
}

export async function listChatMessages(
  session: SessionContext,
  channelKey: string
): Promise<ChatMessage[]> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const profMap = new Map(state.profiles.map((p) => [p.id, p]));
    return state.chatMessages
      .filter((m) => m.channel_key === channelKey)
      .map((m) => ({
        ...m,
        sender_name: profMap.get(m.sender_id)?.full_name || "Teammate",
        sender_title: profMap.get(m.sender_id)?.job_title || "",
        sender_initials: profMap.get(m.sender_id)?.avatar_initials || "KC",
      }));
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const admin = createSupabaseAdminClient();
  const [{ data: msgs }, { data: profiles }, metaRes] = await Promise.all([
    supabase
      .from("chat_messages")
      .select("*")
      .eq("channel_key", channelKey)
      .order("created_at", { ascending: true })
      .limit(250),
    supabase.from("profiles").select("id, full_name, job_title, avatar_initials"),
    admin
      ?.from("application_settings")
      .select("value")
      .eq("key", "chat_meta")
      .maybeSingle() || Promise.resolve({ data: null }),
  ]);
  const profMap = new Map((profiles || []).map((p) => [p.id, p]));
  const metaMap = (metaRes.data?.value || {}) as Record<string, ChatMessageMeta>;
  return (msgs || []).map((m) => {
    const meta = metaMap[m.id] || {};
    return {
      ...m,
      sender_name: profMap.get(m.sender_id)?.full_name || "Teammate",
      sender_title: profMap.get(m.sender_id)?.job_title || "",
      sender_initials: profMap.get(m.sender_id)?.avatar_initials || "KC",
      edited_at: meta.edited_at ?? null,
      is_pinned: Boolean(meta.is_pinned),
      reply_to: meta.reply_to ?? null,
      reactions: meta.reactions ?? {},
      attachment: meta.attachment ?? null,
    };
  }) as ChatMessage[];
}

export async function getChatSidebarMetadata(
  session: SessionContext
): Promise<ChatSidebarMetadata> {
  const unreadByChannel: Record<string, number> = {};
  const peerReadAt: Record<string, string> = {};

  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const myReads = state.chatReadState?.[session.user.id] || {};
    for (const m of state.chatMessages) {
      if (m.channel_key.startsWith("dm:")) {
        const participants = m.channel_key.slice(3).split(":");
        if (!participants.includes(session.user.id)) continue;
      }
      if (m.sender_id === session.user.id) continue;
      const lastSeen = myReads[m.channel_key];
      if (!lastSeen || new Date(m.created_at).getTime() > new Date(lastSeen).getTime()) {
        unreadByChannel[m.channel_key] = (unreadByChannel[m.channel_key] || 0) + 1;
      }
    }
    const onlineUserIds = Array.from(
      new Set([
        session.user.id,
        ...state.attendanceSessions.filter((s) => !s.logout_at).map((s) => s.user_id),
      ])
    );
    return { unreadByChannel, onlineUserIds, peerReadAt };
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { unreadByChannel, onlineUserIds: [session.user.id], peerReadAt };
  }

  const [{ data: msgs }, { data: activeAtt }, { data: readSetting }] = await Promise.all([
    supabase
      .from("chat_messages")
      .select("id, channel_key, sender_id, recipient_id, created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("attendance_sessions").select("user_id").is("logout_at", null),
    admin.from("application_settings").select("value").eq("key", "chat_read_state").maybeSingle(),
  ]);

  const allReadState = (readSetting?.value || {}) as Record<string, Record<string, string>>;
  const myReads = allReadState[session.user.id] || {};

  for (const m of msgs || []) {
    if (m.sender_id !== session.user.id) {
      const lastSeen = myReads[m.channel_key];
      if (!lastSeen || new Date(m.created_at).getTime() > new Date(lastSeen).getTime()) {
        unreadByChannel[m.channel_key] = (unreadByChannel[m.channel_key] || 0) + 1;
      }
    }
  }

  for (const [uid, chMap] of Object.entries(allReadState)) {
    if (uid === session.user.id) continue;
    for (const [chKey, ts] of Object.entries(chMap || {})) {
      if (!peerReadAt[chKey] || new Date(ts).getTime() > new Date(peerReadAt[chKey]).getTime()) {
        peerReadAt[chKey] = ts;
      }
    }
  }

  const onlineUserIds = Array.from(
    new Set([session.user.id, ...(activeAtt || []).map((a) => a.user_id)])
  );

  return { unreadByChannel, onlineUserIds, peerReadAt };
}

export async function markChatChannelRead(
  session: SessionContext,
  channelKey: string
) {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    state.chatReadState = state.chatReadState || {};
    state.chatReadState[session.user.id] = {
      ...(state.chatReadState[session.user.id] || {}),
      [channelKey]: nowIso,
    };
    writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { data: existing } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "chat_read_state")
    .maybeSingle();
  const prev = (existing?.value || {}) as Record<string, Record<string, string>>;
  const next = {
    ...prev,
    [session.user.id]: {
      ...(prev[session.user.id] || {}),
      [channelKey]: nowIso,
    },
  };
  await admin.from("application_settings").upsert({
    key: "chat_read_state",
    value: next,
    updated_by: session.user.id,
  });
}

export async function sendChatMessage(
  session: SessionContext,
  input: {
    channel_key: string;
    recipient_id?: string | null;
    body: string;
    reference_url?: string | null;
    reply_to?: { id: string; sender_name: string; body: string } | null;
    attachment?: { name: string; type: string; data_url: string } | null;
  }
): Promise<ChatMessage> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const msg: ChatMessage = {
      id: newUuid(),
      channel_key: input.channel_key,
      recipient_id: input.recipient_id ?? null,
      sender_id: session.user.id,
      sender_name: session.user.full_name,
      sender_title: session.user.job_title,
      sender_initials: session.user.avatar_initials,
      body: input.body,
      reference_url: input.reference_url ?? null,
      created_at: nowIso,
      edited_at: null,
      is_pinned: false,
      reply_to: input.reply_to ?? null,
      reactions: {},
      attachment: input.attachment ?? null,
    };
    state.chatMessages.push(msg);
    state.chatReadState = state.chatReadState || {};
    state.chatReadState[session.user.id] = {
      ...(state.chatReadState[session.user.id] || {}),
      [input.channel_key]: nowIso,
    };
    writeDevState(state);
    return msg;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("chat_messages")
    .insert({
      channel_key: input.channel_key,
      recipient_id: input.recipient_id ?? null,
      sender_id: session.user.id,
      body: input.body,
      reference_url: input.reference_url ?? null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  if (input.reply_to || input.attachment) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data: existing } = await admin
        .from("application_settings")
        .select("value")
        .eq("key", "chat_meta")
        .maybeSingle();
      const prev = (existing?.value || {}) as Record<string, ChatMessageMeta>;
      prev[data.id] = {
        ...(prev[data.id] || {}),
        reply_to: input.reply_to ?? null,
        attachment: input.attachment ?? null,
      };
      await admin.from("application_settings").upsert({
        key: "chat_meta",
        value: prev,
        updated_by: session.user.id,
      });
    }
  }

  await markChatChannelRead(session, input.channel_key);

  return {
    ...data,
    sender_name: session.user.full_name,
    sender_title: session.user.job_title,
    sender_initials: session.user.avatar_initials,
    edited_at: null,
    is_pinned: false,
    reply_to: input.reply_to ?? null,
    reactions: {},
    attachment: input.attachment ?? null,
  } as ChatMessage;
}

export async function mutateChatMessage(
  session: SessionContext,
  messageId: string,
  input: { action: "edit" | "react" | "pin"; body?: string; emoji?: string }
): Promise<ChatMessage> {
  const nowIso = new Date().toISOString();
  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const idx = state.chatMessages.findIndex((m) => m.id === messageId);
    if (idx < 0) throw new Error("Message not found");
    const msg = { ...state.chatMessages[idx] };

    if (input.action === "edit") {
      if (msg.sender_id !== session.user.id) {
        throw new Error("You can only edit your own messages");
      }
      if (!input.body?.trim()) throw new Error("Message cannot be empty");
      msg.body = input.body.trim();
      msg.edited_at = nowIso;
    } else if (input.action === "pin") {
      msg.is_pinned = !msg.is_pinned;
    } else if (input.action === "react" && input.emoji) {
      const reactions = { ...(msg.reactions || {}) };
      const existingUsers = reactions[input.emoji] || [];
      reactions[input.emoji] = existingUsers.includes(session.user.id)
        ? existingUsers.filter((u) => u !== session.user.id)
        : [...existingUsers, session.user.id];
      if (reactions[input.emoji].length === 0) delete reactions[input.emoji];
      msg.reactions = reactions;
    }

    state.chatMessages[idx] = msg;
    writeDevState(state);
    return msg;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data: msgRow, error } = await admin
    .from("chat_messages")
    .select("*")
    .eq("id", messageId)
    .single();
  if (error || !msgRow) throw new Error("Message not found");

  if (msgRow.recipient_id && msgRow.recipient_id !== session.user.id && msgRow.sender_id !== session.user.id) {
    throw new Error("Not authorized for this conversation");
  }

  const { data: metaRes } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "chat_meta")
    .maybeSingle();
  const metaMap = (metaRes?.value || {}) as Record<string, ChatMessageMeta>;
  const currentMeta = { ...(metaMap[messageId] || {}) };

  let updatedBody = msgRow.body;
  if (input.action === "edit") {
    if (msgRow.sender_id !== session.user.id) {
      throw new Error("You can only edit your own messages");
    }
    if (!input.body?.trim()) throw new Error("Message cannot be empty");
    updatedBody = input.body.trim();
    const { error: updErr } = await admin
      .from("chat_messages")
      .update({ body: updatedBody })
      .eq("id", messageId);
    if (updErr) throw new Error(updErr.message);
    currentMeta.edited_at = nowIso;
  } else if (input.action === "pin") {
    currentMeta.is_pinned = !currentMeta.is_pinned;
  } else if (input.action === "react" && input.emoji) {
    const reactions = { ...(currentMeta.reactions || {}) };
    const users = reactions[input.emoji] || [];
    reactions[input.emoji] = users.includes(session.user.id)
      ? users.filter((u) => u !== session.user.id)
      : [...users, session.user.id];
    if (reactions[input.emoji].length === 0) delete reactions[input.emoji];
    currentMeta.reactions = reactions;
  }

  metaMap[messageId] = currentMeta;
  await admin.from("application_settings").upsert({
    key: "chat_meta",
    value: metaMap,
    updated_by: session.user.id,
  });

  const { data: prof } = await admin
    .from("profiles")
    .select("full_name, job_title, avatar_initials")
    .eq("id", msgRow.sender_id)
    .maybeSingle();

  return {
    ...msgRow,
    body: updatedBody,
    sender_name: prof?.full_name || "Teammate",
    sender_title: prof?.job_title || "",
    sender_initials: prof?.avatar_initials || "KC",
    edited_at: currentMeta.edited_at ?? null,
    is_pinned: Boolean(currentMeta.is_pinned),
    reply_to: currentMeta.reply_to ?? null,
    reactions: currentMeta.reactions ?? {},
    attachment: currentMeta.attachment ?? null,
  } as ChatMessage;
}

export async function deleteChatMessage(session: SessionContext, messageId: string) {
  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const target = state.chatMessages.find((m) => m.id === messageId);
    if (!target) throw new Error("Message not found");
    if (target.sender_id !== session.user.id && session.user.role_id !== "team_lead") {
      throw new Error("Only the sender or Team Lead can delete this message");
    }
    state.chatMessages = state.chatMessages.filter((m) => m.id !== messageId);
    writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data: target, error } = await admin
    .from("chat_messages")
    .select("*")
    .eq("id", messageId)
    .single();
  if (error || !target) throw new Error("Message not found");
  if (target.sender_id !== session.user.id && session.user.role_id !== "team_lead") {
    throw new Error("Only the sender or Team Lead can delete this message");
  }

  await admin.from("chat_messages").delete().eq("id", messageId);
}

export interface ShellNavCounts {
  pendingOrders: number;
  unfulfilledOrders: number;
  overdueOrders: number;
  onHoldOrders: number;
  notifications: number;
  pendingTasks: number;
}

export async function getShellNavCounts(
  session: SessionContext
): Promise<ShellNavCounts> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    const now = Date.now();
    const pendingOrders = state.orders.filter(
      (o) => !o.is_cancelled && o.internal_status !== "completed"
    ).length;
    const unfulfilledOrders = state.orders.filter(
      (o) =>
        !o.is_cancelled &&
        (o.shopify_fulfillment_status === "unfulfilled" ||
          o.shopify_fulfillment_status === "partial")
    ).length;
    const overdueOrders = state.orders.filter(
      (o) =>
        !o.is_cancelled &&
        o.internal_status !== "completed" &&
        o.shopify_fulfillment_status !== "fulfilled" &&
        now > new Date(o.due_at).getTime()
    ).length;
    const onHoldOrders = state.orders.filter(
      (o) => !o.is_cancelled && o.internal_status === "on_hold"
    ).length;
    const notifications = state.teamTasks.filter(
      (t) => t.assigned_to === session.user.id && t.update_requested
    ).length + state.queue.filter((q) => q.status === "failed").length;
    const pendingTasks = state.teamTasks.filter(
      (t) => t.status !== "completed"
    ).length;
    return {
      pendingOrders,
      unfulfilledOrders,
      overdueOrders,
      onHoldOrders,
      notifications,
      pendingTasks,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      pendingOrders: 0,
      unfulfilledOrders: 0,
      overdueOrders: 0,
      onHoldOrders: 0,
      notifications: 0,
      pendingTasks: 0,
    };
  }

  const nowIso = new Date().toISOString();
  const [
    { count: pendingOrders },
    { count: unfulfilledOrders },
    { count: overdueOrders },
    { count: onHoldOrders },
    { count: pendingTasks },
    { count: updateRequests },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("is_cancelled", false)
      .neq("internal_status", "completed"),
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("is_cancelled", false)
      .in("shopify_fulfillment_status", ["unfulfilled", "partial"]),
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("is_cancelled", false)
      .neq("internal_status", "completed")
      .neq("shopify_fulfillment_status", "fulfilled")
      .lt("due_at", nowIso),
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("is_cancelled", false)
      .eq("internal_status", "on_hold"),
    supabase
      .from("team_tasks")
      .select("*", { count: "exact", head: true })
      .neq("status", "completed"),
    supabase
      .from("team_tasks")
      .select("*", { count: "exact", head: true })
      .eq("assigned_to", session.user.id)
      .eq("update_requested", true),
  ]);

  return {
    pendingOrders: pendingOrders || 0,
    unfulfilledOrders: unfulfilledOrders || 0,
    overdueOrders: overdueOrders || 0,
    onHoldOrders: onHoldOrders || 0,
    notifications: updateRequests || 0,
    pendingTasks: pendingTasks || 0,
  };
}

let shopifyLiveSyncInFlight: Promise<{
  triggered: boolean;
  skippedReason?: string;
  fetched: number;
  upserted: number;
  last_sync_at: string | null;
  auto_live_sync: boolean;
  sync_interval_seconds: number;
}> | null = null;

export async function runShopifyLiveSyncIfDue(
  actorId: string | null,
  isDev: boolean,
  force = false
): Promise<{
  triggered: boolean;
  skippedReason?: string;
  fetched: number;
  upserted: number;
  last_sync_at: string | null;
  auto_live_sync: boolean;
  sync_interval_seconds: number;
}> {
  if (shopifyLiveSyncInFlight) {
    return shopifyLiveSyncInFlight;
  }

  shopifyLiveSyncInFlight = (async () => {
    let autoLiveSync = true;
    let syncIntervalSeconds = 45;
    let lastSyncAt: string | null = null;

    if (isDev) {
      const { readDevState } = await getDevLib();
      const state = readDevState();
      autoLiveSync = state.shopifyStore.auto_live_sync ?? true;
      syncIntervalSeconds = Math.max(15, state.shopifyStore.sync_interval_seconds ?? 45);
      lastSyncAt = state.shopifyStore.last_sync_at || null;
    } else {
      const admin = createSupabaseAdminClient();
      if (admin) {
        const [{ data: store }, { data: sec }] = await Promise.all([
          admin
            .from("shopify_stores")
            .select("last_sync_at")
            .eq("is_primary", true)
            .maybeSingle(),
          admin
            .from("application_settings")
            .select("value")
            .eq("key", "shopify_secrets")
            .maybeSingle(),
        ]);
        const secVal = (sec?.value || {}) as Record<string, unknown>;
        autoLiveSync = secVal.auto_live_sync !== false;
        syncIntervalSeconds = Math.max(
          15,
          typeof secVal.sync_interval_seconds === "number" ? secVal.sync_interval_seconds : 45
        );
        lastSyncAt = (store?.last_sync_at as string | null) || null;
      }
    }

    if (!force && !autoLiveSync) {
      return {
        triggered: false,
        skippedReason: "auto_live_sync_disabled",
        fetched: 0,
        upserted: 0,
        last_sync_at: lastSyncAt,
        auto_live_sync: autoLiveSync,
        sync_interval_seconds: syncIntervalSeconds,
      };
    }

    const cfg = await getEffectiveShopifyConfig(isDev);
    if (!cfg) {
      return {
        triggered: false,
        skippedReason: "unconfigured",
        fetched: 0,
        upserted: 0,
        last_sync_at: lastSyncAt,
        auto_live_sync: autoLiveSync,
        sync_interval_seconds: syncIntervalSeconds,
      };
    }

    if (!force && lastSyncAt) {
      const elapsedMs = Date.now() - new Date(lastSyncAt).getTime();
      if (elapsedMs < syncIntervalSeconds * 1000) {
        return {
          triggered: false,
          skippedReason: "debounced",
          fetched: 0,
          upserted: 0,
          last_sync_at: lastSyncAt,
          auto_live_sync: autoLiveSync,
          sync_interval_seconds: syncIntervalSeconds,
        };
      }
    }

    const result = await runShopifySync(actorId, "incremental", isDev);
    return {
      triggered: true,
      fetched: result.fetched,
      upserted: result.upserted,
      last_sync_at: new Date().toISOString(),
      auto_live_sync: autoLiveSync,
      sync_interval_seconds: syncIntervalSeconds,
    };
  })();

  try {
    return await shopifyLiveSyncInFlight;
  } finally {
    shopifyLiveSyncInFlight = null;
  }
}

const DEFAULT_INSTAGRAM_STATS: InstagramAccountStats = {
  username: "",
  ig_user_id: "",
  has_access_token: false,
  display_name: "K. Chinnadurai & Co",
  profile_picture_url: null,
  followers_count: null,
  previous_followers_count: null,
  follows_count: null,
  media_count: null,
  source: "unconfigured",
  auto_refresh: true,
  last_synced_at: null,
  last_error: null,
};

function sanitizeInstagramStats(
  raw?: Partial<InstagramAccountStats> & { access_token?: string }
): InstagramAccountStats {
  const merged = { ...DEFAULT_INSTAGRAM_STATS, ...(raw || {}) };
  return {
    username: merged.username,
    ig_user_id: merged.ig_user_id,
    has_access_token: Boolean(raw?.access_token || merged.has_access_token),
    display_name: merged.display_name,
    profile_picture_url: merged.profile_picture_url,
    followers_count: merged.followers_count,
    previous_followers_count: merged.previous_followers_count,
    follows_count: merged.follows_count,
    media_count: merged.media_count,
    source: merged.source,
    auto_refresh: merged.auto_refresh,
    last_synced_at: merged.last_synced_at,
    last_error: merged.last_error,
  };
}

export async function getInstagramStats(
  session: SessionContext
): Promise<InstagramAccountStats> {
  if (session.isDevFixture) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return sanitizeInstagramStats(state.instagramState);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_INSTAGRAM_STATS;

  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "instagram_account")
    .maybeSingle();

  return sanitizeInstagramStats(
    (data?.value as Partial<InstagramAccountStats> & { access_token?: string }) || undefined
  );
}

export async function saveInstagramConfig(
  session: SessionContext,
  input: {
    username?: string;
    ig_user_id?: string;
    access_token?: string;
    followers_count?: number | null;
    auto_refresh?: boolean;
  }
): Promise<InstagramAccountStats> {
  if (!["team_lead", "ecommerce_manager", "creative_staff"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead, Ecommerce Manager, or Creative Staff can configure Instagram");
  }

  const normalizedUsername =
    input.username !== undefined ? input.username.trim().replace(/^@+/, "") : undefined;
  const normalizedIgId = input.ig_user_id !== undefined ? input.ig_user_id.trim() : undefined;

  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const prev = state.instagramState || { ...DEFAULT_INSTAGRAM_STATS, access_token: "" };
    const nextToken =
      input.access_token !== undefined && input.access_token.trim() !== ""
        ? input.access_token.trim()
        : prev.access_token || "";
    const nextUsername = normalizedUsername ?? prev.username;
    const nextIgId = normalizedIgId ?? prev.ig_user_id;
    const nextAuto = input.auto_refresh ?? prev.auto_refresh ?? true;

    let nextFollowers = prev.followers_count;
    let nextPrevFollowers = prev.previous_followers_count;
    let nextFollows = prev.follows_count;
    let nextMedia = prev.media_count;
    let nextDisplayName = prev.display_name || "K. Chinnadurai & Co";
    let nextAvatar = prev.profile_picture_url;
    let nextSource = prev.source;
    let nextError: string | null = null;
    let nextSyncedAt = prev.last_synced_at;

    if (nextUsername || (nextIgId && nextToken)) {
      const live = await fetchInstagramLiveStats({
        username: nextUsername,
        igUserId: nextIgId,
        accessToken: nextToken,
      });
      if (typeof live.followers_count === "number") {
        if (prev.followers_count !== null && prev.followers_count !== live.followers_count) {
          nextPrevFollowers = prev.followers_count;
        }
        nextFollowers = live.followers_count;
        nextFollows = live.follows_count ?? nextFollows;
        nextMedia = live.media_count ?? nextMedia;
        nextDisplayName = live.display_name || nextDisplayName;
        nextAvatar = live.profile_picture_url || nextAvatar;
        nextSource =
          live.source === "graph_api" || live.source === "public_profile"
            ? live.source
            : nextSource;
        nextSyncedAt = new Date().toISOString();
        nextError = null;
      } else {
        nextError = live.error ?? null;
      }
    }

    if (
      input.followers_count !== undefined &&
      input.followers_count !== null &&
      (nextSource === "unconfigured" || nextSource === "manual" || nextFollowers === null)
    ) {
      if (prev.followers_count !== null && prev.followers_count !== input.followers_count) {
        nextPrevFollowers = prev.followers_count;
      }
      nextFollowers = input.followers_count;
      nextSource = "manual";
      nextSyncedAt = new Date().toISOString();
    }

    state.instagramState = {
      username: nextUsername,
      ig_user_id: nextIgId,
      has_access_token: Boolean(nextToken),
      display_name: nextDisplayName,
      profile_picture_url: nextAvatar,
      followers_count: nextFollowers,
      previous_followers_count: nextPrevFollowers,
      follows_count: nextFollows,
      media_count: nextMedia,
      source: nextSource,
      auto_refresh: nextAuto,
      last_synced_at: nextSyncedAt,
      last_error: nextError,
      access_token: nextToken,
    };
    writeDevState(state);
    return sanitizeInstagramStats(state.instagramState);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");

  const { data: existingRow } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "instagram_account")
    .maybeSingle();

  const prev = (existingRow?.value || {}) as Partial<InstagramAccountStats> & {
    access_token?: string;
  };
  const nextToken =
    input.access_token !== undefined && input.access_token.trim() !== ""
      ? input.access_token.trim()
      : prev.access_token || "";
  const nextUsername = normalizedUsername ?? prev.username ?? "";
  const nextIgId = normalizedIgId ?? prev.ig_user_id ?? "";
  const nextAuto = input.auto_refresh ?? prev.auto_refresh ?? true;

  let nextFollowers = prev.followers_count ?? null;
  let nextPrevFollowers = prev.previous_followers_count ?? null;
  let nextFollows = prev.follows_count ?? null;
  let nextMedia = prev.media_count ?? null;
  let nextDisplayName = prev.display_name || "K. Chinnadurai & Co";
  let nextAvatar = prev.profile_picture_url ?? null;
  let nextSource: InstagramAccountStats["source"] = prev.source || "unconfigured";
  let nextError: string | null = null;
  let nextSyncedAt = prev.last_synced_at ?? null;

  if (nextUsername || (nextIgId && nextToken)) {
    const live = await fetchInstagramLiveStats({
      username: nextUsername,
      igUserId: nextIgId,
      accessToken: nextToken,
    });
    if (typeof live.followers_count === "number") {
      if (prev.followers_count !== null && prev.followers_count !== undefined && prev.followers_count !== live.followers_count) {
        nextPrevFollowers = prev.followers_count;
      }
      nextFollowers = live.followers_count;
      nextFollows = live.follows_count ?? nextFollows;
      nextMedia = live.media_count ?? nextMedia;
      nextDisplayName = live.display_name || nextDisplayName;
      nextAvatar = live.profile_picture_url || nextAvatar;
      nextSource =
        live.source === "graph_api" || live.source === "public_profile"
          ? live.source
          : nextSource;
      nextSyncedAt = new Date().toISOString();
      nextError = null;
    } else {
      nextError = live.error ?? null;
    }
  }

  if (
    input.followers_count !== undefined &&
    input.followers_count !== null &&
    (nextSource === "unconfigured" || nextSource === "manual" || nextFollowers === null)
  ) {
    if (prev.followers_count !== null && prev.followers_count !== undefined && prev.followers_count !== input.followers_count) {
      nextPrevFollowers = prev.followers_count;
    }
    nextFollowers = input.followers_count;
    nextSource = "manual";
    nextSyncedAt = new Date().toISOString();
  }

  const stored = {
    username: nextUsername,
    ig_user_id: nextIgId,
    has_access_token: Boolean(nextToken),
    display_name: nextDisplayName,
    profile_picture_url: nextAvatar,
    followers_count: nextFollowers,
    previous_followers_count: nextPrevFollowers,
    follows_count: nextFollows,
    media_count: nextMedia,
    source: nextSource,
    auto_refresh: nextAuto,
    last_synced_at: nextSyncedAt,
    last_error: nextError,
    access_token: nextToken,
  };

  await admin.from("application_settings").upsert({
    key: "instagram_account",
    value: stored,
    updated_by: session.user.id,
  });

  return sanitizeInstagramStats(stored);
}

export async function refreshInstagramStats(
  session: SessionContext,
  force = false
): Promise<InstagramAccountStats> {
  if (session.isDevFixture) {
    const { readDevState, writeDevState } = await getDevLib();
    const state = readDevState();
    const prev = state.instagramState || { ...DEFAULT_INSTAGRAM_STATS, access_token: "" };
    if (!prev.username && !(prev.ig_user_id && prev.access_token)) {
      return sanitizeInstagramStats(prev);
    }
    if (!force && prev.last_synced_at) {
      const elapsedMs = Date.now() - new Date(prev.last_synced_at).getTime();
      if (elapsedMs < 60_000) {
        return sanitizeInstagramStats(prev);
      }
    }
    const live = await fetchInstagramLiveStats({
      username: prev.username,
      igUserId: prev.ig_user_id,
      accessToken: prev.access_token,
    });
    if (typeof live.followers_count === "number") {
      const nextPrev =
        prev.followers_count !== null && prev.followers_count !== live.followers_count
          ? prev.followers_count
          : prev.previous_followers_count;
      state.instagramState = {
        ...prev,
        display_name: live.display_name || prev.display_name,
        profile_picture_url: live.profile_picture_url || prev.profile_picture_url,
        followers_count: live.followers_count,
        previous_followers_count: nextPrev,
        follows_count: live.follows_count ?? prev.follows_count,
        media_count: live.media_count ?? prev.media_count,
        source:
          live.source === "graph_api" || live.source === "public_profile"
            ? live.source
            : prev.source,
        last_synced_at: new Date().toISOString(),
        last_error: null,
      };
    } else {
      state.instagramState = {
        ...prev,
        last_synced_at: new Date().toISOString(),
        last_error: live.error ?? null,
      };
    }
    writeDevState(state);
    return sanitizeInstagramStats(state.instagramState);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_INSTAGRAM_STATS;

  const { data: existingRow } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "instagram_account")
    .maybeSingle();

  const prev = (existingRow?.value || {}) as Partial<InstagramAccountStats> & {
    access_token?: string;
  };
  if (!prev.username && !(prev.ig_user_id && prev.access_token)) {
    return sanitizeInstagramStats(prev);
  }
  if (!force && prev.last_synced_at) {
    const elapsedMs = Date.now() - new Date(prev.last_synced_at).getTime();
    if (elapsedMs < 60_000) {
      return sanitizeInstagramStats(prev);
    }
  }

  const live = await fetchInstagramLiveStats({
    username: prev.username,
    igUserId: prev.ig_user_id,
    accessToken: prev.access_token,
  });

  const nextStored: InstagramAccountStats & { access_token?: string } =
    typeof live.followers_count === "number"
      ? {
          username: prev.username ?? "",
          ig_user_id: prev.ig_user_id ?? "",
          has_access_token: Boolean(prev.access_token || prev.has_access_token),
          display_name: live.display_name || prev.display_name || "K. Chinnadurai & Co",
          profile_picture_url: live.profile_picture_url || prev.profile_picture_url || null,
          followers_count: live.followers_count,
          previous_followers_count:
            prev.followers_count !== null &&
            prev.followers_count !== undefined &&
            prev.followers_count !== live.followers_count
              ? prev.followers_count
              : prev.previous_followers_count ?? null,
          follows_count: live.follows_count ?? prev.follows_count ?? null,
          media_count: live.media_count ?? prev.media_count ?? null,
          source:
            live.source === "graph_api" || live.source === "public_profile"
              ? live.source
              : prev.source || "unconfigured",
          auto_refresh: prev.auto_refresh ?? true,
          last_synced_at: new Date().toISOString(),
          last_error: null,
          access_token: prev.access_token,
        }
      : {
          username: prev.username ?? "",
          ig_user_id: prev.ig_user_id ?? "",
          has_access_token: Boolean(prev.access_token || prev.has_access_token),
          display_name: prev.display_name || "K. Chinnadurai & Co",
          profile_picture_url: prev.profile_picture_url ?? null,
          followers_count: prev.followers_count ?? null,
          previous_followers_count: prev.previous_followers_count ?? null,
          follows_count: prev.follows_count ?? null,
          media_count: prev.media_count ?? null,
          source: prev.source || "unconfigured",
          auto_refresh: prev.auto_refresh ?? true,
          last_synced_at: new Date().toISOString(),
          last_error: live.error ?? null,
          access_token: prev.access_token,
        };

  await admin.from("application_settings").upsert({
    key: "instagram_account",
    value: nextStored,
    updated_by: session.user.id,
  });

  return sanitizeInstagramStats(nextStored);
}

export const DEFAULT_CUSTOMER_APP_CONFIG: CustomerAppConfig = {
  config_version: 1,
  updated_at: new Date().toISOString(),
  brand_name: "K. Chinnadurai & Co.",
  brand_tagline: "Authentic Heritage Craft, Delivered Nationwide",
  announcement_enabled: true,
  announcement_text: "Complimentary pan-India insured dispatch on orders above ₹2,500",
  accent_color: "#cf1872",
  hero_tone: "editorial",
  corner_style: "soft",
  whatsapp_support_number: "",
  maintenance_mode: false,
  maintenance_message: "Storefront is briefly updating collections. We will be back shortly.",
  show_prices: true,
  allow_cod_orders: true,
  allow_whatsapp_checkout: true,
  min_shell_version: "1.0.0",
  collections: ["Brassware", "Silk & Handloom", "Pooja Essentials", "Gift Boxes"],
  banners: [
    {
      id: "banner-heritage",
      eyebrow: "Flagship Craftsmanship",
      title: "Artisanal Brassware & Temple Classics",
      subtitle: "Direct from K. Chinnadurai & Co. — verified dispatch tracking in real time.",
      cta_label: "Explore Catalog",
      collection_tag: "All",
      image_url: null,
      is_active: true,
    },
  ],
  sections: [
    { id: "sec-announcement", type: "announcement", label: "Top Announcement Bar", is_visible: true },
    { id: "sec-hero", type: "hero", label: "Hero Showcase", is_visible: true },
    { id: "sec-collections", type: "collections", label: "Collection Filters", is_visible: true },
    { id: "sec-catalog", type: "catalog", label: "Live Product Catalog", is_visible: true },
    { id: "sec-tracker", type: "tracker", label: "Live Order Tracking", is_visible: true },
    { id: "sec-trust", type: "trust_strip", label: "Quality & Dispatch Guarantees", is_visible: true },
  ],
  curated_products: [],
};

let shopifyCatalogMemoryCache: { fetchedAt: number; products: StorefrontProduct[] } | null = null;

export async function getCustomerAppConfig(isDev = isDevFixtureMode()): Promise<CustomerAppConfig> {
  if (isDev) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    return {
      ...DEFAULT_CUSTOMER_APP_CONFIG,
      ...(state.customerAppConfig || {}),
    };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_CUSTOMER_APP_CONFIG;

  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "customer_app_config")
    .maybeSingle();

  if (!data?.value) return DEFAULT_CUSTOMER_APP_CONFIG;
  return {
    ...DEFAULT_CUSTOMER_APP_CONFIG,
    ...(data.value as Partial<CustomerAppConfig>),
  };
}

export async function saveCustomerAppConfig(
  session: SessionContext,
  input: Omit<CustomerAppConfig, "config_version" | "updated_at" | "curated_products"> & {
    curated_products?: StorefrontProduct[];
  }
): Promise<CustomerAppConfig> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can publish live app changes");
  }

  const prev = await getCustomerAppConfig(session.isDevFixture);
  const nextConfig: CustomerAppConfig = {
    ...DEFAULT_CUSTOMER_APP_CONFIG,
    ...input,
    curated_products: input.curated_products ?? prev.curated_products ?? [],
    config_version: (prev.config_version || 1) + 1,
    updated_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    state.customerAppConfig = nextConfig;
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: session.user.id,
      actor_name: session.user.full_name,
      action: "customer_app_config_published",
      entity_type: "application_settings",
      entity_id: null,
      metadata: { config_version: nextConfig.config_version },
      created_at: nextConfig.updated_at,
    });
    writeDevState(state);
    return nextConfig;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");

  await admin.from("application_settings").upsert({
    key: "customer_app_config",
    value: nextConfig,
    updated_by: session.user.id,
  });

  await admin.from("audit_logs").insert({
    actor_id: session.user.id,
    action: "customer_app_config_published",
    entity_type: "application_settings",
    metadata: { config_version: nextConfig.config_version },
  });

  return nextConfig;
}

export async function getPublicStorefrontData(
  isDev = isDevFixtureMode(),
  forceRefreshCatalog = false
): Promise<{
  config: CustomerAppConfig;
  products: StorefrontProduct[];
  shopifyConnected: boolean;
}> {
  const [config, shopifyCfg] = await Promise.all([
    getCustomerAppConfig(isDev),
    getEffectiveShopifyConfig(isDev),
  ]);

  let shopifyProducts: StorefrontProduct[] = [];
  if (shopifyCfg) {
    const cacheFresh =
      !forceRefreshCatalog &&
      shopifyCatalogMemoryCache &&
      Date.now() - shopifyCatalogMemoryCache.fetchedAt < 180_000;
    if (cacheFresh && shopifyCatalogMemoryCache) {
      shopifyProducts = shopifyCatalogMemoryCache.products;
    } else {
      try {
        shopifyProducts = await fetchShopifyCatalogProducts(shopifyCfg, 40);
        shopifyCatalogMemoryCache = { fetchedAt: Date.now(), products: shopifyProducts };
      } catch {
        shopifyProducts = shopifyCatalogMemoryCache?.products || [];
      }
    }
  }

  const combined = [...shopifyProducts, ...(config.curated_products || [])];
  return {
    config,
    products: combined,
    shopifyConnected: Boolean(shopifyCfg),
  };
}

export async function createCustomerOrder(
  isDev: boolean,
  input: {
    customer_name: string;
    customer_phone: string;
    customer_email?: string;
    address1: string;
    city: string;
    province?: string;
    zip: string;
    payment_method: "cod" | "shopify_invoice" | "whatsapp_confirm";
    notes?: string;
    items: Array<{
      product_id: string;
      variant_id: string;
      title: string;
      variant_title?: string | null;
      sku?: string | null;
      image_url?: string | null;
      quantity: number;
      unit_price: number;
    }>;
  }
): Promise<{
  order_number: string;
  invoice_url: string | null;
  total_amount: number;
  currency: string;
}> {
  const nowIso = new Date().toISOString();
  const dueIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const totalAmount = input.items.reduce((acc, it) => acc + it.unit_price * it.quantity, 0);
  const randSuffix = Math.floor(1000 + Math.random() * 9000);
  const ymd = getIstBusinessDate(nowIso).replace(/-/g, "").slice(2);
  let orderNumber = `#KC-${ymd}-${randSuffix}`;
  let shopifyOrderId = `kc-app-${crypto.randomUUID()}`;
  let invoiceUrl: string | null = null;

  const shopifyCfg = await getEffectiveShopifyConfig(isDev);
  if (shopifyCfg && input.payment_method === "shopify_invoice") {
    try {
      const draft = await createShopifyDraftCheckout(shopifyCfg, {
        customerName: input.customer_name,
        email: input.customer_email || undefined,
        phone: input.customer_phone,
        shippingAddress: {
          address1: input.address1,
          city: input.city,
          province: input.province,
          zip: input.zip,
        },
        note: input.notes,
        lineItems: input.items.map((it) => ({
          variantId: it.variant_id,
          title: it.title,
          price: it.unit_price,
          quantity: it.quantity,
        })),
      });
      if (draft) {
        shopifyOrderId = draft.id;
        orderNumber = draft.name || orderNumber;
        invoiceUrl = draft.invoiceUrl || null;
      }
    } catch {
      // Fallback cleanly to direct KC Order Desk order when Draft Order scope is not granted
    }
  }

  if (isDev) {
    const { readDevState, writeDevState, newUuid } = await getDevLib();
    const state = readDevState();
    const orderId = newUuid();
    state.orders.unshift({
      id: orderId,
      shopify_store_id: state.shopifyStore.id,
      shopify_order_id: shopifyOrderId,
      shopify_order_number: orderNumber,
      shopify_created_at: nowIso,
      business_date: getIstBusinessDate(nowIso),
      customer_name: input.customer_name,
      customer_email: input.customer_email || null,
      customer_phone: input.customer_phone,
      shipping_address: {
        address1: input.address1,
        city: input.city,
        province: input.province || undefined,
        zip: input.zip,
        country: "India",
      },
      shipping_method:
        input.payment_method === "cod"
          ? "Cash on Delivery"
          : input.payment_method === "whatsapp_confirm"
            ? "WhatsApp Confirmed"
            : "Shopify Checkout",
      tracking_number: null,
      tracking_company: null,
      tracking_url: null,
      currency: "INR",
      total_amount: totalAmount,
      shopify_payment_status: "pending",
      shopify_fulfillment_status: "unfulfilled",
      internal_status: "unassigned",
      priority: "normal",
      assigned_staff_id: null,
      assigned_staff_name: null,
      assigned_at: null,
      last_status_updated_at: nowIso,
      completed_at: null,
      hold_reason_code: null,
      hold_reason_notes: input.notes || null,
      carried_forward_count: 0,
      is_cancelled: false,
      cancelled_at: null,
      cancel_reason: null,
      due_at: dueIso,
      dispatch_confirmed_by: null,
      dispatch_confirmed_at: null,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      items: input.items.map((it) => ({
        id: newUuid(),
        order_id: orderId,
        shopify_line_item_id: it.variant_id,
        product_title: it.title,
        variant_title: it.variant_title || null,
        sku: it.sku || null,
        quantity: it.quantity,
        fulfilled_quantity: 0,
        unit_price: it.unit_price,
        image_url: it.image_url || null,
      })),
    });
    writeDevState(state);
    return { order_number: orderNumber, invoice_url: invoiceUrl, total_amount: totalAmount, currency: "INR" };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");

  const { data: primaryStore } = await admin
    .from("shopify_stores")
    .select("id")
    .eq("is_primary", true)
    .maybeSingle();

  const { data: inserted, error } = await admin
    .from("orders")
    .insert({
      shopify_store_id: primaryStore?.id || null,
      shopify_order_id: shopifyOrderId,
      shopify_order_number: orderNumber,
      shopify_created_at: nowIso,
      business_date: getIstBusinessDate(nowIso),
      customer_name: input.customer_name,
      customer_email: input.customer_email || null,
      customer_phone: input.customer_phone,
      shipping_address: {
        address1: input.address1,
        city: input.city,
        province: input.province || undefined,
        zip: input.zip,
        country: "India",
      },
      shipping_method:
        input.payment_method === "cod"
          ? "Cash on Delivery"
          : input.payment_method === "whatsapp_confirm"
            ? "WhatsApp Confirmed"
            : "Shopify Checkout",
      currency: "INR",
      total_amount: totalAmount,
      shopify_payment_status: "pending",
      shopify_fulfillment_status: "unfulfilled",
      internal_status: "unassigned",
      priority: "normal",
      due_at: dueIso,
      hold_reason_notes: input.notes || null,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    throw new Error(error?.message || "Failed to place order");
  }

  await admin.from("order_items").insert(
    input.items.map((it) => ({
      order_id: inserted.id,
      shopify_line_item_id: `${it.variant_id}:${crypto.randomUUID().slice(0, 8)}`,
      product_title: it.title,
      variant_title: it.variant_title || null,
      sku: it.sku || null,
      quantity: it.quantity,
      fulfilled_quantity: 0,
      unit_price: it.unit_price,
      image_url: it.image_url || null,
    }))
  );

  return { order_number: orderNumber, invoice_url: invoiceUrl, total_amount: totalAmount, currency: "INR" };
}

function contactMatchesOrder(
  order: { customer_phone: string | null; customer_email: string | null },
  contact: string
): boolean {
  const cleanContact = contact.trim().toLowerCase();
  if (cleanContact.includes("@")) {
    return (order.customer_email || "").trim().toLowerCase() === cleanContact;
  }
  const inputDigits = cleanContact.replace(/\D/g, "");
  const storedDigits = (order.customer_phone || "").replace(/\D/g, "");
  if (inputDigits.length < 6 || storedDigits.length < 6) return false;
  return storedDigits.endsWith(inputDigits.slice(-8)) || inputDigits.endsWith(storedDigits.slice(-8));
}

export async function lookupCustomerOrderStatus(
  isDev: boolean,
  orderNumber: string,
  contact: string
): Promise<CustomerOrderStatusView | null> {
  const normalizedNum = orderNumber.trim().replace(/^#/, "").toLowerCase();

  let matched: Order | null = null;
  if (isDev) {
    const { readDevState } = await getDevLib();
    const state = readDevState();
    matched =
      state.orders.find(
        (o) =>
          o.shopify_order_number.replace(/^#/, "").toLowerCase() === normalizedNum &&
          contactMatchesOrder(o, contact)
      ) || null;
  } else {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    const { data } = await admin
      .from("orders")
      .select("*, items:order_items(*)")
      .or(
        `shopify_order_number.ilike.#${normalizedNum},shopify_order_number.ilike.${normalizedNum}`
      )
      .limit(5);
    const list = (data || []) as Order[];
    matched = list.find((o) => contactMatchesOrder(o, contact)) || null;
  }

  if (!matched) return null;
  return {
    order_number: matched.shopify_order_number,
    created_at: matched.shopify_created_at,
    currency: matched.currency,
    total_amount: matched.total_amount,
    payment_status: matched.shopify_payment_status,
    fulfillment_status: matched.shopify_fulfillment_status,
    internal_status: matched.internal_status,
    is_cancelled: matched.is_cancelled,
    tracking_number: matched.tracking_number,
    tracking_company: matched.tracking_company,
    tracking_url: matched.tracking_url,
    customer_name: matched.customer_name,
    shipping_city: matched.shipping_address?.city || null,
    items: (matched.items || []).map((it) => ({
      title: it.product_title,
      variant_title: it.variant_title,
      quantity: it.quantity,
      unit_price: it.unit_price,
      image_url: it.image_url,
    })),
  };
}
