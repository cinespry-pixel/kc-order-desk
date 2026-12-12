import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { getIstBusinessDate } from "@/lib/timezone";
import type {
  ApplicationSettings,
  AuditLog,
  EscalationHistoryItem,
  EscalationRule,
  InternalNote,
  NotificationQueueItem,
  NotificationRecipient,
  NotificationSchedule,
  NotificationTemplate,
  Order,
  OrderStatusHistory,
  PendingReason,
  Profile,
  ShopifyStore,
  StaffMember,
  SyncLog,
  WebhookEvent,
} from "@/lib/types";

export interface DevFixtureState {
  profiles: Profile[];
  passwords: Record<string, string>;
  staffMembers: StaffMember[];
  shopifyStore: ShopifyStore;
  pendingReasons: PendingReason[];
  orders: Order[];
  statusHistory: OrderStatusHistory[];
  internalNotes: InternalNote[];
  recipients: NotificationRecipient[];
  templates: NotificationTemplate[];
  schedules: NotificationSchedule[];
  queue: NotificationQueueItem[];
  escalationRules: EscalationRule[];
  escalationHistory: EscalationHistoryItem[];
  syncLogs: SyncLog[];
  webhookEvents: WebhookEvent[];
  auditLogs: AuditLog[];
  settings: ApplicationSettings;
  whatsappSecrets: {
    phone_number_id: string;
    business_account_id: string;
    access_token: string;
    verify_token: string;
    app_secret: string;
  };
}

const STATE_FILE = path.join(os.tmpdir(), "kc-order-desk-dev-state-v2.json");

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600000).toISOString();
}

function buildInitialDevState(): DevFixtureState {
  const nowIso = new Date().toISOString();
  const mdId = "11111111-1111-4111-8111-111111111101";
  const leadId = "11111111-1111-4111-8111-111111111102";
  const staff1Id = "11111111-1111-4111-8111-111111111103";
  const staff2Id = "11111111-1111-4111-8111-111111111104";
  const staff3Id = "11111111-1111-4111-8111-111111111105";
  const storeId = "22222222-2222-4222-8222-222222222201";

  const profiles: Profile[] = [
    {
      id: mdId,
      role_id: "managing_director",
      full_name: "K. Chinnadurai",
      email: "md@kchinnadurai.in",
      phone_e164: "+919840010001",
      avatar_initials: "KC",
      is_active: true,
      theme_preference: "light",
      last_seen_at: nowIso,
      created_at: hoursAgo(720),
      updated_at: nowIso,
    },
    {
      id: leadId,
      role_id: "team_lead",
      full_name: "Karthik Narayanan",
      email: "lead@kchinnadurai.in",
      phone_e164: "+919840010002",
      avatar_initials: "KN",
      is_active: true,
      theme_preference: "light",
      last_seen_at: nowIso,
      created_at: hoursAgo(720),
      updated_at: nowIso,
    },
    {
      id: staff1Id,
      role_id: "staff",
      full_name: "Sasi",
      email: "sasi@kchinnadurai.in",
      phone_e164: "+919840010003",
      avatar_initials: "SA",
      is_active: true,
      theme_preference: "light",
      last_seen_at: hoursAgo(1),
      created_at: hoursAgo(720),
      updated_at: nowIso,
    },
    {
      id: staff2Id,
      role_id: "staff",
      full_name: "Nithya",
      email: "nithya@kchinnadurai.in",
      phone_e164: "+919840010004",
      avatar_initials: "NI",
      is_active: true,
      theme_preference: "light",
      last_seen_at: hoursAgo(2),
      created_at: hoursAgo(720),
      updated_at: nowIso,
    },
    {
      id: staff3Id,
      role_id: "staff",
      full_name: "Kumutha",
      email: "kumutha@kchinnadurai.in",
      phone_e164: "+919840010005",
      avatar_initials: "KU",
      is_active: true,
      theme_preference: "light",
      last_seen_at: hoursAgo(0.5),
      created_at: hoursAgo(720),
      updated_at: nowIso,
    },
  ];

  const passwords: Record<string, string> = {
    "md@kchinnadurai.in": "KcDesk!2026",
    "lead@kchinnadurai.in": "KcDesk!2026",
    "sasi@kchinnadurai.in": "KcDesk!2026",
    "nithya@kchinnadurai.in": "KcDesk!2026",
    "kumutha@kchinnadurai.in": "KcDesk!2026",
  };

  const staffMembers: StaffMember[] = [
    {
      id: staff1Id,
      staff_code: "STF-01",
      daily_target: 12,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 45,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[2],
    },
    {
      id: staff2Id,
      staff_code: "STF-02",
      daily_target: 12,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 45,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[3],
    },
    {
      id: staff3Id,
      staff_code: "STF-03",
      daily_target: 12,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 45,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[4],
    },
  ];

  const pendingReasons: PendingReason[] = [
    {
      code: "stock_unavailable",
      label: "Stock unavailable",
      description: "Item out of stock in warehouse or awaiting restock batch.",
      requires_notes: false,
      is_active: true,
      sort_order: 1,
    },
    {
      code: "customer_confirmation_pending",
      label: "Customer confirmation pending",
      description: "Awaiting customer confirmation on address, COD, or substitution.",
      requires_notes: false,
      is_active: true,
      sort_order: 2,
    },
    {
      code: "customization_pending",
      label: "Customization pending",
      description: "Order requires tailoring, engraving, gift wrap, or custom spec.",
      requires_notes: false,
      is_active: true,
      sort_order: 3,
    },
    {
      code: "payment_pending",
      label: "Payment pending",
      description: "Payment capture or verification still pending.",
      requires_notes: false,
      is_active: true,
      sort_order: 4,
    },
    {
      code: "courier_issue",
      label: "Courier issue",
      description: "AWB generation failed, pincode embargo, or pickup exception.",
      requires_notes: false,
      is_active: true,
      sort_order: 5,
    },
    {
      code: "other_reason",
      label: "Other reason",
      description: "Specify operational blocker in internal notes.",
      requires_notes: true,
      is_active: true,
      sort_order: 6,
    },
  ];

  const catalog = [
    { title: "Kanchipuram Pure Silk Saree — Temple Border", variant: "Crimson / Zari", sku: "KCS-SILK-104", price: 14800 },
    { title: "Chettinad Handloom Cotton Saree", variant: "Mustard & Indigo", sku: "KCS-COT-218", price: 3250 },
    { title: "Kumbakonam Brass Nilavilakku Pair (9-inch)", variant: "Antique Matte", sku: "KCH-BRS-042", price: 4600 },
    { title: "Madras Filter Coffee Heritage Brass Davara Set", variant: "Hammered Finish", sku: "KCH-COF-011", price: 1450 },
    { title: "Handwoven Silk Dhoti & Angavastram Set", variant: "Ivory / Gold Kasavu", sku: "KCS-DHT-305", price: 5900 },
    { title: "Tanjore Sandalwood Dhoop & Puja Hamper", variant: "Gift Box (12 Units)", sku: "KCH-PUJ-089", price: 1890 },
  ];

  const customers = [
    { name: "Raghavan Venkat", city: "Chennai", province: "Tamil Nadu", phone: "+919840112233" },
    { name: "Lakshmi Balasubramanian", city: "Bengaluru", province: "Karnataka", phone: "+919900223344" },
    { name: "Suresh Iyer", city: "Mumbai", province: "Maharashtra", phone: "+919820334455" },
    { name: "Ananya Deshmukh", city: "Pune", province: "Maharashtra", phone: "+919765445566" },
    { name: "Prakash Rajagopal", city: "Coimbatore", province: "Tamil Nadu", phone: "+919443556677" },
    { name: "Deepika Nambiar", city: "Kochi", province: "Kerala", phone: "+919895667788" },
    { name: "Vikramaditya Rao", city: "Hyderabad", province: "Telangana", phone: "+919849778899" },
    { name: "Shruti Sundararajan", city: "Madurai", province: "Tamil Nadu", phone: "+919442889900" },
  ];

  const seedSpecs: Array<{
    num: string;
    hrsAgo: number;
    pay: Order["shopify_payment_status"];
    fulfill: Order["shopify_fulfillment_status"];
    internal: Order["internal_status"];
    staffId: string | null;
    priority: Order["priority"];
    holdReason?: Order["hold_reason_code"];
    holdNotes?: string;
    cancelled?: boolean;
    carried?: number;
  }> = [
    { num: "#KC-4081", hrsAgo: 78, pay: "paid", fulfill: "unfulfilled", internal: "on_hold", staffId: staff1Id, priority: "urgent", holdReason: "customization_pending", holdNotes: "Blouse tassel & fall pico requested by customer", carried: 3 },
    { num: "#KC-4082", hrsAgo: 54, pay: "paid", fulfill: "partial", internal: "processing", staffId: staff2Id, priority: "high", carried: 2 },
    { num: "#KC-4083", hrsAgo: 32, pay: "pending", fulfill: "unfulfilled", internal: "on_hold", staffId: staff3Id, priority: "high", holdReason: "payment_pending", holdNotes: "NEFT reference awaited from buyer", carried: 1 },
    { num: "#KC-4084", hrsAgo: 28, pay: "paid", fulfill: "unfulfilled", internal: "packing", staffId: staff1Id, priority: "normal", carried: 1 },
    { num: "#KC-4085", hrsAgo: 26, pay: "paid", fulfill: "unfulfilled", internal: "on_hold", staffId: staff2Id, priority: "normal", holdReason: "stock_unavailable", holdNotes: "Awaiting fresh Kumbakonam batch tomorrow morning", carried: 1 },
    { num: "#KC-4086", hrsAgo: 18, pay: "paid", fulfill: "unfulfilled", internal: "ready_to_dispatch", staffId: staff3Id, priority: "high" },
    { num: "#KC-4087", hrsAgo: 15, pay: "paid", fulfill: "fulfilled", internal: "completed", staffId: staff1Id, priority: "normal" },
    { num: "#KC-4088", hrsAgo: 12, pay: "paid", fulfill: "fulfilled", internal: "completed", staffId: staff2Id, priority: "normal" },
    { num: "#KC-4089", hrsAgo: 9, pay: "authorized", fulfill: "unfulfilled", internal: "assigned", staffId: staff3Id, priority: "normal" },
    { num: "#KC-4090", hrsAgo: 6, pay: "paid", fulfill: "unfulfilled", internal: "processing", staffId: staff1Id, priority: "normal" },
    { num: "#KC-4091", hrsAgo: 4.5, pay: "paid", fulfill: "unfulfilled", internal: "completed", staffId: staff2Id, priority: "normal" },
    { num: "#KC-4092", hrsAgo: 3.5, pay: "paid", fulfill: "unfulfilled", internal: "completed", staffId: staff3Id, priority: "normal" },
    { num: "#KC-4093", hrsAgo: 2.5, pay: "paid", fulfill: "unfulfilled", internal: "unassigned", staffId: null, priority: "urgent" },
    { num: "#KC-4094", hrsAgo: 1.8, pay: "pending", fulfill: "unfulfilled", internal: "unassigned", staffId: null, priority: "normal" },
    { num: "#KC-4095", hrsAgo: 1.1, pay: "paid", fulfill: "partial", internal: "unassigned", staffId: null, priority: "high" },
    { num: "#KC-4096", hrsAgo: 0.5, pay: "paid", fulfill: "unfulfilled", internal: "unassigned", staffId: null, priority: "normal" },
    { num: "#KC-4097", hrsAgo: 20, pay: "refunded", fulfill: "restocked", internal: "unassigned", staffId: null, priority: "low", cancelled: true },
  ];

  const orders: Order[] = seedSpecs.map((spec, idx) => {
    const orderId = `33333333-3333-4333-8333-${String(idx + 1).padStart(12, "0")}`;
    const createdAt = hoursAgo(spec.hrsAgo);
    const dueAt = new Date(new Date(createdAt).getTime() + 24 * 3600000).toISOString();
    const cust = customers[idx % customers.length];
    const itemA = catalog[idx % catalog.length];
    const itemB = catalog[(idx + 2) % catalog.length];
    const staffProfile = profiles.find((p) => p.id === spec.staffId);
    const isCompleted = spec.internal === "completed";
    const isFulfilled = spec.fulfill === "fulfilled";

    const items = [
      {
        id: `44444444-4444-4444-8444-${String(idx * 2 + 1).padStart(12, "0")}`,
        order_id: orderId,
        shopify_line_item_id: `gid://shopify/LineItem/${91000 + idx * 2}`,
        product_title: itemA.title,
        variant_title: itemA.variant,
        sku: itemA.sku,
        quantity: 1 + (idx % 2),
        fulfilled_quantity: isFulfilled ? 1 + (idx % 2) : spec.fulfill === "partial" ? 1 : 0,
        unit_price: itemA.price,
        image_url: null,
      },
      ...(idx % 3 === 0
        ? [
            {
              id: `44444444-4444-4444-8444-${String(idx * 2 + 2).padStart(12, "0")}`,
              order_id: orderId,
              shopify_line_item_id: `gid://shopify/LineItem/${91001 + idx * 2}`,
              product_title: itemB.title,
              variant_title: itemB.variant,
              sku: itemB.sku,
              quantity: 1,
              fulfilled_quantity: isFulfilled ? 1 : 0,
              unit_price: itemB.price,
              image_url: null,
            },
          ]
        : []),
    ];

    const total = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);

    return {
      id: orderId,
      shopify_store_id: storeId,
      shopify_order_id: `gid://shopify/Order/${5800010 + idx}`,
      shopify_order_number: spec.num,
      shopify_created_at: createdAt,
      business_date: getIstBusinessDate(createdAt),
      customer_name: cust.name,
      customer_email: `${cust.name.toLowerCase().replace(/\s+/g, ".")}@example.in`,
      customer_phone: cust.phone,
      shipping_address: {
        address1: `${14 + idx} Cathedral Road`,
        city: cust.city,
        province: cust.province,
        zip: `6000${10 + idx}`,
        country: "India",
      },
      shipping_method: idx % 2 === 0 ? "BlueDart Express Air" : "Delhivery Surface Priority",
      tracking_number: isFulfilled ? `BD${7742100 + idx}` : null,
      tracking_company: isFulfilled ? "BlueDart" : null,
      tracking_url: isFulfilled ? `https://bluedart.example/track/BD${7742100 + idx}` : null,
      currency: "INR",
      total_amount: total,
      shopify_payment_status: spec.pay,
      shopify_fulfillment_status: spec.fulfill,
      internal_status: spec.internal,
      is_cancelled: Boolean(spec.cancelled),
      cancelled_at: spec.cancelled ? hoursAgo(12) : null,
      cancel_reason: spec.cancelled ? "CUSTOMER" : null,
      priority: spec.priority,
      assigned_staff_id: spec.staffId,
      assigned_staff_name: staffProfile?.full_name || null,
      assigned_at: spec.staffId ? hoursAgo(Math.max(0.4, spec.hrsAgo - 1)) : null,
      last_status_updated_at: hoursAgo(Math.min(spec.hrsAgo, 3)),
      completed_at: isCompleted ? hoursAgo(1.2) : null,
      hold_reason_code: spec.holdReason || null,
      hold_reason_notes: spec.holdNotes || null,
      carried_forward_count: spec.carried || 0,
      due_at: dueAt,
      dispatch_confirmed_by: isFulfilled ? leadId : null,
      dispatch_confirmed_at: isFulfilled ? hoursAgo(1.1) : null,
      version: 1,
      created_at: createdAt,
      updated_at: nowIso,
      items,
    };
  });

  const statusHistory: OrderStatusHistory[] = orders
    .filter((o) => o.internal_status !== "unassigned")
    .map((o, idx) => ({
      id: `55555555-5555-4555-8555-${String(idx + 1).padStart(12, "0")}`,
      order_id: o.id,
      changed_by: o.assigned_staff_id || leadId,
      changed_by_name: o.assigned_staff_name || "Karthik Narayanan",
      previous_status: "assigned",
      new_status: o.internal_status,
      hold_reason_code: o.hold_reason_code,
      notes: o.hold_reason_notes || "Workflow progressed in Order Desk",
      changed_at: o.last_status_updated_at,
    }));

  const internalNotes: InternalNote[] = [
    {
      id: "66666666-6666-4666-8666-000000000001",
      order_id: orders[0].id,
      author_id: staff1Id,
      author_name: "Sasi",
      body: "Spoke with Mylapore weaving studio; tassel finishing completes by 17:00 IST today.",
      is_pinned: true,
      created_at: hoursAgo(4),
    },
    {
      id: "66666666-6666-4666-8666-000000000002",
      order_id: orders[5].id,
      author_id: staff3Id,
      author_name: "Kumutha",
      body: "Packed in moisture-proof silk sleeve. Ready for BlueDart pickup scan.",
      is_pinned: false,
      created_at: hoursAgo(1.5),
    },
  ];

  const recipients: NotificationRecipient[] = profiles.map((p) => ({
    id: `77777777-7777-4777-8777-${p.id.slice(-12)}`,
    profile_id: p.id,
    role_label:
      p.role_id === "managing_director"
        ? "Managing Director"
        : p.role_id === "team_lead"
          ? "Team Lead"
          : "Ecommerce Staff",
    display_name: p.full_name,
    phone_e164: p.phone_e164 || "+919840010000",
    opted_in: true,
    opted_in_at: hoursAgo(400),
    receives_management_reports: p.role_id !== "staff",
    receives_staff_reminders: p.role_id === "staff",
    receives_escalations: true,
    is_active: true,
  }));

  const templates: NotificationTemplate[] = [
    {
      id: "tmpl-1",
      template_key: "morning_management_report",
      meta_template_name: "kc_morning_management_v1",
      language_code: "en",
      category: "UTILITY",
      variable_mapping: ["date_ist", "new_orders", "prev_pending", "total_workload"],
      body_preview: "KC ORDER DESK — MORNING REPORT ({{1}})\nNew Orders: {{2}}\nPrevious Pending: {{3}}",
      is_approved: true,
      is_active: true,
    },
    {
      id: "tmpl-2",
      template_key: "staff_allocation_report",
      meta_template_name: "kc_staff_allocation_v1",
      language_code: "en",
      category: "UTILITY",
      variable_mapping: ["staff_name", "assigned_count", "daily_target", "dashboard_url"],
      body_preview: "KC ORDER DESK — ALLOCATION ({{1}})\nAssigned: {{2}} / Target {{3}}",
      is_approved: true,
      is_active: true,
    },
    {
      id: "tmpl-3",
      template_key: "staff_pending_reminder",
      meta_template_name: "kc_staff_reminder_v1",
      language_code: "en",
      category: "UTILITY",
      variable_mapping: ["staff_name", "remaining_count", "overdue_count", "slot_label"],
      body_preview: "KC ORDER DESK — {{4}}\nRemaining: {{2}} ({{3}} overdue)",
      is_approved: true,
      is_active: true,
    },
    {
      id: "tmpl-4",
      template_key: "midday_management_report",
      meta_template_name: "kc_midday_performance_v1",
      language_code: "en",
      category: "UTILITY",
      variable_mapping: ["fulfilled_count", "remaining_count", "completion_pct", "staff_summary"],
      body_preview: "KC ORDER DESK — MIDDAY REPORT\nFulfilled: {{1}} | Remaining: {{2}} ({{3}}%)",
      is_approved: true,
      is_active: true,
    },
    {
      id: "tmpl-5",
      template_key: "daily_closing_report",
      meta_template_name: "kc_daily_closing_v1",
      language_code: "en",
      category: "UTILITY",
      variable_mapping: ["total_assigned", "fulfilled", "remaining", "completion_pct"],
      body_preview: "KC ORDER DESK — DAILY CLOSING REPORT\nTotal: {{1}} | Fulfilled: {{2}} | Remaining: {{3}}",
      is_approved: true,
      is_active: true,
    },
  ];

  const schedules: NotificationSchedule[] = [
    {
      id: "sched-0900",
      schedule_key: "morning_mgmt",
      label: "Morning Report (MD & Team Lead)",
      ist_time: "09:00:00",
      cron_expression: "30 3 * * 1-6",
      report_type: "morning_management_report",
      target_audience: "management",
      is_enabled: true,
      last_run_at: hoursAgo(3),
      last_run_business_date: getIstBusinessDate(),
      last_run_status: "sent",
    },
    {
      id: "sched-0905",
      schedule_key: "morning_staff_alloc",
      label: "Individual Allocation Report (Staff)",
      ist_time: "09:05:00",
      cron_expression: "35 3 * * 1-6",
      report_type: "staff_allocation_report",
      target_audience: "staff",
      is_enabled: true,
      last_run_at: hoursAgo(2.9),
      last_run_business_date: getIstBusinessDate(),
      last_run_status: "sent",
    },
    {
      id: "sched-1130",
      schedule_key: "midmorning_reminder",
      label: "Pending Order Reminder (Staff)",
      ist_time: "11:30:00",
      cron_expression: "0 6 * * 1-6",
      report_type: "staff_pending_reminder",
      target_audience: "staff",
      is_enabled: true,
      last_run_at: hoursAgo(1),
      last_run_business_date: getIstBusinessDate(),
      last_run_status: "sent",
    },
    {
      id: "sched-1400",
      schedule_key: "midday_mgmt",
      label: "Midday Performance Report (MD & Team Lead)",
      ist_time: "14:00:00",
      cron_expression: "30 8 * * 1-6",
      report_type: "midday_management_report",
      target_audience: "management",
      is_enabled: true,
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
    },
    {
      id: "sched-1630",
      schedule_key: "afternoon_reminder",
      label: "Remaining Order Reminder (Staff)",
      ist_time: "16:30:00",
      cron_expression: "0 11 * * 1-6",
      report_type: "staff_pending_reminder",
      target_audience: "staff",
      is_enabled: true,
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
    },
    {
      id: "sched-1830",
      schedule_key: "closing_mgmt",
      label: "Final Daily Closing Report (MD & Team Lead)",
      ist_time: "18:30:00",
      cron_expression: "0 13 * * 1-6",
      report_type: "daily_closing_report",
      target_audience: "management",
      is_enabled: true,
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
    },
  ];

  const escalationRules: EscalationRule[] = [
    {
      id: "rule-24h",
      rule_key: "esc_24h",
      label: "Order Pending 24 Hours",
      trigger_type: "pending_24h",
      threshold_hours: 24,
      cooldown_hours: 12,
      notify_roles: ["staff"],
      exclude_on_hold: false,
      is_enabled: true,
    },
    {
      id: "rule-48h",
      rule_key: "esc_48h",
      label: "Order Pending 48 Hours",
      trigger_type: "pending_48h",
      threshold_hours: 48,
      cooldown_hours: 12,
      notify_roles: ["team_lead"],
      exclude_on_hold: false,
      is_enabled: true,
    },
    {
      id: "rule-72h",
      rule_key: "esc_72h",
      label: "Order Pending 72 Hours",
      trigger_type: "pending_72h",
      threshold_hours: 72,
      cooldown_hours: 24,
      notify_roles: ["team_lead", "managing_director"],
      exclude_on_hold: false,
      is_enabled: true,
    },
    {
      id: "rule-stale",
      rule_key: "esc_stale_staff",
      label: "Staff Not Updating Assigned Orders",
      trigger_type: "stale_staff_update",
      threshold_hours: 6,
      cooldown_hours: 6,
      notify_roles: ["team_lead"],
      exclude_on_hold: true,
      is_enabled: true,
    },
    {
      id: "rule-target",
      rule_key: "esc_target_missed",
      label: "Daily Target Not Achieved",
      trigger_type: "target_missed",
      threshold_hours: 0,
      cooldown_hours: 24,
      notify_roles: ["team_lead", "managing_director"],
      exclude_on_hold: false,
      is_enabled: true,
    },
    {
      id: "rule-complete",
      rule_key: "esc_daily_completed",
      label: "All Daily Orders Completed",
      trigger_type: "daily_completed",
      threshold_hours: 0,
      cooldown_hours: 24,
      notify_roles: ["team_lead", "managing_director"],
      exclude_on_hold: false,
      is_enabled: false,
    },
  ];

  const queue: NotificationQueueItem[] = [
    {
      id: "nq-1",
      idempotency_key: `morning:${getIstBusinessDate()}:${recipients[0].id}`,
      recipient_id: recipients[0].id,
      recipient_name: recipients[0].display_name,
      recipient_phone: recipients[0].phone_e164,
      template_id: "tmpl-1",
      report_type: "morning_management_report",
      payload: { source: "fixture_schedule" },
      rendered_text:
        "KC ORDER DESK — MORNING REPORT\nToday's new orders: 7\nPrevious pending: 6\nTotal daily workload: 13",
      status: "dry_run",
      attempts: 1,
      max_attempts: 4,
      next_retry_at: hoursAgo(3),
      scheduled_for: hoursAgo(3),
      sent_at: hoursAgo(3),
      meta_message_id: "wamid.dryrun.morning01",
      last_error: null,
      created_at: hoursAgo(3),
    },
  ];

  const escalationHistory: EscalationHistoryItem[] = [
    {
      id: "eh-1",
      idempotency_key: "esc_72h:initial-01",
      rule_id: "rule-72h",
      rule_label: "Order Pending 72 Hours",
      order_id: orders[0].id,
      order_number: orders[0].shopify_order_number,
      staff_id: staff1Id,
      staff_name: "Sasi",
      notified_roles: ["team_lead", "managing_director"],
      summary: "Order #KC-4081 pending 78h (Customization pending)",
      triggered_at: hoursAgo(2),
      resolved_at: null,
    },
  ];

  const shopifyStore: ShopifyStore = {
    id: storeId,
    store_name: "K. Chinnadurai & Co. Flagship",
    shop_domain: "k-chinnadurai-co.myshopify.com",
    api_version: "2025-01",
    is_primary: true,
    is_connected: false,
    last_sync_at: hoursAgo(0.25),
    last_order_cursor: "eyJsYXN0X2lkIjo1ODAwMDI2fQ==",
    last_health_check_at: hoursAgo(0.25),
    last_health_status: "dev_fixture_mode",
    webhook_verified: false,
  };

  const syncLogs: SyncLog[] = [
    {
      id: "sync-1",
      store_id: storeId,
      sync_type: "incremental",
      status: "completed",
      orders_fetched: 17,
      orders_upserted: 17,
      cursor_before: null,
      cursor_after: shopifyStore.last_order_cursor,
      error_details: null,
      triggered_by: leadId,
      started_at: hoursAgo(0.26),
      finished_at: hoursAgo(0.25),
    },
  ];

  const webhookEvents: WebhookEvent[] = [
    {
      id: "wh-1",
      provider: "shopify",
      external_event_id: "evt_shopify_fixture_001",
      topic: "orders/create",
      signature_valid: true,
      payload: { order_number: "#KC-4096" },
      processed: true,
      error_message: null,
      received_at: hoursAgo(0.5),
      processed_at: hoursAgo(0.5),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: "aud-1",
      actor_id: leadId,
      actor_name: "Karthik Narayanan",
      action: "shopify_incremental_sync",
      entity_type: "shopify_stores",
      entity_id: storeId,
      metadata: { orders_upserted: 17 },
      created_at: hoursAgo(0.25),
    },
    {
      id: "aud-2",
      actor_id: staff2Id,
      actor_name: "Nithya",
      action: "order_status_updated",
      entity_type: "orders",
      entity_id: orders[10].id,
      metadata: { order_number: "#KC-4091", from: "ready_to_dispatch", to: "completed" },
      created_at: hoursAgo(1.2),
    },
    {
      id: "aud-3",
      actor_id: leadId,
      actor_name: "Karthik Narayanan",
      action: "shopify_explicit_fulfillment",
      entity_type: "orders",
      entity_id: orders[6].id,
      metadata: { order_number: "#KC-4087", tracking: "BD7742106" },
      created_at: hoursAgo(1.1),
    },
  ];

  const settings: ApplicationSettings = {
    company_profile: {
      company_name: "K. Chinnadurai & Co.",
      desk_name: "KC Order Desk",
      timezone: "Asia/Kolkata",
      currency: "INR",
    },
    working_calendar: {
      working_days: [1, 2, 3, 4, 5, 6],
      start_ist: "09:00",
      end_ist: "18:30",
      holidays: ["2026-01-26", "2026-08-15", "2026-10-02"],
    },
    allocation_config: {
      auto_allocate_enabled: true,
      strategy: "balanced_oldest_first",
      carry_forward_enabled: true,
      preserve_incomplete_assignments: true,
      max_batch_size: 200,
    },
    whatsapp_config: {
      dry_run: true,
      api_version: "v21.0",
      max_retries: 4,
      phone_number_id: "",
      business_account_id: "",
      has_access_token: false,
      has_app_secret: false,
      has_verify_token: false,
      last_verified_at: null,
      last_verified_status: "unconfigured",
    },
  };

  const whatsappSecrets = {
    phone_number_id: "",
    business_account_id: "",
    access_token: "",
    verify_token: "",
    app_secret: "",
  };

  return {
    profiles,
    passwords,
    staffMembers,
    shopifyStore,
    pendingReasons,
    orders,
    statusHistory,
    internalNotes,
    recipients,
    templates,
    schedules,
    queue,
    escalationRules,
    escalationHistory,
    syncLogs,
    webhookEvents,
    auditLogs,
    settings,
    whatsappSecrets,
  };
}

export function readDevState(): DevFixtureState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, "utf8");
      return JSON.parse(raw) as DevFixtureState;
    }
  } catch {
    // Re-seed if corrupted
  }
  const initial = buildInitialDevState();
  writeDevState(initial);
  return initial;
}

export function writeDevState(state: DevFixtureState): void {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
}

export function resetDevState(): DevFixtureState {
  const fresh = buildInitialDevState();
  writeDevState(fresh);
  return fresh;
}

export function newUuid(): string {
  return crypto.randomUUID();
}
