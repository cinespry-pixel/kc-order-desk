import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { getIstBusinessDate } from "@/lib/timezone";
import type {
  ApplicationSettings,
  AttendanceSession,
  AuditLog,
  ChatMessage,
  ContentComment,
  ContentIdea,
  CustomerAppConfig,
  EscalationHistoryItem,
  EscalationRule,
  InstagramAccountStats,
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
  StorefrontProduct,
  SyncLog,
  TaskUpdateItem,
  TeamTask,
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
  teamTasks: TeamTask[];
  taskUpdates: TaskUpdateItem[];
  attendanceSessions: AttendanceSession[];
  contentIdeas: ContentIdea[];
  contentComments: ContentComment[];
  chatMessages: ChatMessage[];
  chatReadState?: Record<string, Record<string, string>>;
  shopifySecrets: {
    auth_mode?: "client_credentials" | "oauth" | "direct_token";
    shop_domain: string;
    client_id?: string;
    client_secret?: string;
    admin_token: string;
    refresh_token?: string;
    token_expires_at?: string | null;
    webhook_secret: string;
    api_version: string;
    auto_live_sync?: boolean;
    sync_interval_seconds?: number;
  };
  whatsappSecrets: {
    phone_number_id: string;
    business_account_id: string;
    access_token: string;
    verify_token: string;
    app_secret: string;
  };
  instagramState?: InstagramAccountStats & {
    access_token?: string;
  };
  customerAppConfig?: CustomerAppConfig;
  shopifyCatalogCache?: StorefrontProduct[];
  aiTraining?: Record<string, unknown>;
  aiOs?: {
    knowledgeDocs: Array<Record<string, unknown>>;
    knowledgeChunks: Array<Record<string, unknown>>;
    conversations: Array<Record<string, unknown>>;
    messages: Array<Record<string, unknown>>;
    memories: Array<Record<string, unknown>>;
    userPrefs: Record<string, Record<string, unknown>>;
    insights: Array<Record<string, unknown>>;
    usageLogs: Array<Record<string, unknown>>;
    actionAudits: Array<Record<string, unknown>>;
    providerConfigs?: Record<string, Record<string, unknown>>;
    diagnosticsLogs?: Array<Record<string, unknown>>;
  };
  marketing?: {
    contacts: Array<Record<string, unknown>>;
    segments: Array<Record<string, unknown>>;
    conversations: Array<Record<string, unknown>>;
    messages: Array<Record<string, unknown>>;
    templates: Array<Record<string, unknown>>;
    campaigns: Array<Record<string, unknown>>;
    instagramRules: Array<Record<string, unknown>>;
    instagramLogs: Array<Record<string, unknown>>;
    flows: Array<Record<string, unknown>>;
    flowRuns: Array<Record<string, unknown>>;
    socialPosts: Array<Record<string, unknown>>;
    voiceAgents: Array<Record<string, unknown>>;
    voiceCalls: Array<Record<string, unknown>>;
    providers: Record<
      string,
      {
        status: "unconfigured" | "configured" | "connected" | "error";
        config: Record<string, string | boolean | number>;
        secrets: Record<string, string>;
        last_tested_at: string | null;
        last_error: string | null;
      }
    >;
    apiLogs: Array<Record<string, unknown>>;
    controls: {
      emergency_stop: boolean;
      sandbox_mode: boolean;
      require_campaign_approval: boolean;
      daily_spend_limit_inr: number;
      default_frequency_cap_hours: number;
      quiet_hours_start: string;
      quiet_hours_end: string;
      attribution_window_days: number;
      branches: string[];
    };
  };
}

const STATE_FILE = path.join(os.tmpdir(), "kc-order-desk-dev-state-v4.json");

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
  const mgrKanishId = "11111111-1111-4111-8111-111111111106";
  const editorSoriId = "11111111-1111-4111-8111-111111111107";
  const camSakthiId = "11111111-1111-4111-8111-111111111108";
  const storeId = "22222222-2222-4222-8222-222222222201";

  const profiles: Profile[] = [
    {
      id: mdId,
      role_id: "managing_director",
      full_name: "Siva Keerthivasan",
      job_title: "Managing Director",
      email: "md@kchinnadurai.in",
      phone_e164: "+919840010001",
      avatar_initials: "SK",
      is_active: true,
      theme_preference: "light",
      last_seen_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: leadId,
      role_id: "team_lead",
      full_name: "Deepak",
      job_title: "Team Lead",
      email: "lead@kchinnadurai.in",
      phone_e164: "+919840010002",
      avatar_initials: "DE",
      is_active: true,
      theme_preference: "light",
      last_seen_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: mgrKanishId,
      role_id: "ecommerce_manager",
      full_name: "Kanish",
      job_title: "Ecommerce Manager",
      email: "kanish@kchinnadurai.in",
      phone_e164: "+919840010006",
      avatar_initials: "KA",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: staff1Id,
      role_id: "staff",
      full_name: "Sasi",
      job_title: "Order Processing",
      email: "sasi@kchinnadurai.in",
      phone_e164: "+919840010003",
      avatar_initials: "SA",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: staff2Id,
      role_id: "staff",
      full_name: "Nithiya",
      job_title: "Order Processing",
      email: "nithya@kchinnadurai.in",
      phone_e164: "+919840010004",
      avatar_initials: "NI",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: staff3Id,
      role_id: "staff",
      full_name: "Kumutha",
      job_title: "Order Processing",
      email: "kumutha@kchinnadurai.in",
      phone_e164: "+919840010005",
      avatar_initials: "KU",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: editorSoriId,
      role_id: "creative_staff",
      full_name: "Sori Muthu",
      job_title: "Video Editor",
      email: "sorimuthu@kchinnadurai.in",
      phone_e164: "+919840010007",
      avatar_initials: "SM",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: camSakthiId,
      role_id: "creative_staff",
      full_name: "Sakthi",
      job_title: "Camera Man",
      email: "sakthi@kchinnadurai.in",
      phone_e164: "+919840010008",
      avatar_initials: "SKM",
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const passwords: Record<string, string> = {
    "md@kchinnadurai.in": "KcDesk!2026",
    "lead@kchinnadurai.in": "KcDesk!2026",
    "kanish@kchinnadurai.in": "KcDesk!2026",
    "sasi@kchinnadurai.in": "KcDesk!2026",
    "nithya@kchinnadurai.in": "KcDesk!2026",
    "kumutha@kchinnadurai.in": "KcDesk!2026",
    "sorimuthu@kchinnadurai.in": "KcDesk!2026",
    "sakthi@kchinnadurai.in": "KcDesk!2026",
  };

  const staffMembers: StaffMember[] = [
    {
      id: staff1Id,
      staff_code: "STF-01",
      daily_target: 25,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 100,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[3],
    },
    {
      id: staff2Id,
      staff_code: "STF-02",
      daily_target: 25,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 100,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[4],
    },
    {
      id: staff3Id,
      staff_code: "STF-03",
      daily_target: 25,
      is_available: true,
      auto_allocate_enabled: true,
      max_concurrent_orders: 100,
      shift_start_ist: "09:00:00",
      shift_end_ist: "18:30:00",
      profile: profiles[5],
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

  const recipients: NotificationRecipient[] = profiles.map((p) => ({
    id: `77777777-7777-4777-8777-${p.id.slice(-12)}`,
    profile_id: p.id,
    role_label: p.job_title || p.role_id,
    display_name: p.full_name,
    phone_e164: p.phone_e164 || "+919840010000",
    opted_in: true,
    opted_in_at: nowIso,
    receives_management_reports:
      p.role_id === "managing_director" ||
      p.role_id === "team_lead" ||
      p.role_id === "ecommerce_manager",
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
      body_preview: "KC ORDER DESK — WORKLOAD ({{1}})\nActive: {{2}} / Target {{3}}",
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
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
    },
    {
      id: "sched-0905",
      schedule_key: "morning_staff_alloc",
      label: "Morning Queue Summary (Staff)",
      ist_time: "09:05:00",
      cron_expression: "35 3 * * 1-6",
      report_type: "staff_allocation_report",
      target_audience: "staff",
      is_enabled: true,
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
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
      last_run_at: null,
      last_run_business_date: null,
      last_run_status: null,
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

  const shopifyStore: ShopifyStore = {
    id: storeId,
    store_name: "K. Chinnadurai & Co.",
    shop_domain: "",
    api_version: "2025-01",
    is_primary: true,
    is_connected: false,
    last_sync_at: null,
    last_order_cursor: null,
    last_health_check_at: null,
    last_health_status: "unconfigured",
    webhook_verified: false,
    has_admin_token: false,
    has_webhook_secret: false,
    auto_live_sync: true,
    sync_interval_seconds: 45,
  };

  const shopifySecrets = {
    auth_mode: "client_credentials" as const,
    shop_domain: "",
    client_id: "",
    client_secret: "",
    admin_token: "",
    refresh_token: "",
    token_expires_at: null,
    webhook_secret: "",
    api_version: "2026-01",
    auto_live_sync: true,
    sync_interval_seconds: 45,
  };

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
      auto_allocate_enabled: false,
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
    orders: [],
    statusHistory: [],
    internalNotes: [],
    recipients,
    templates,
    schedules,
    queue: [],
    escalationRules,
    escalationHistory: [],
    syncLogs: [],
    webhookEvents: [],
    auditLogs: [],
    settings,
    teamTasks: [],
    taskUpdates: [],
    attendanceSessions: [],
    contentIdeas: [],
    contentComments: [],
    chatMessages: [],
    chatReadState: {},
    shopifySecrets,
    whatsappSecrets,
    instagramState: {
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
      access_token: "",
    },
    customerAppConfig: {
      config_version: 1,
      updated_at: nowIso,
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
    },
    shopifyCatalogCache: [],
    marketing: {
      contacts: [],
      segments: [],
      conversations: [],
      messages: [],
      templates: [],
      campaigns: [],
      instagramRules: [],
      instagramLogs: [],
      flows: [],
      flowRuns: [],
      socialPosts: [],
      voiceAgents: [],
      voiceCalls: [],
      providers: {},
      apiLogs: [],
      controls: {
        emergency_stop: false,
        sandbox_mode: true,
        require_campaign_approval: true,
        daily_spend_limit_inr: 15000,
        default_frequency_cap_hours: 24,
        quiet_hours_start: "21:00",
        quiet_hours_end: "09:00",
        attribution_window_days: 7,
        branches: ["Main Flagship", "T. Nagar Silk Showroom", "Madurai Heritage", "Online Shopify"],
      },
    },
  };
}

/**
 * Isolated test-only order generator used exclusively by Vitest unit tests.
 */
export function buildUnitTestOrders(staffMembers: StaffMember[]): Order[] {
  const s1 = staffMembers[0]?.id || null;
  const s2 = staffMembers[1]?.id || null;
  const createdOld = hoursAgo(78);
  const createdNew = hoursAgo(2);
  return [
    {
      id: "unit-order-1",
      shopify_store_id: "store-1",
      shopify_order_id: "gid://shopify/Order/1001",
      shopify_order_number: "#KC-4081",
      shopify_created_at: createdOld,
      business_date: getIstBusinessDate(createdOld),
      customer_name: "Test Buyer 1",
      customer_email: null,
      customer_phone: "+919840011111",
      shipping_address: {},
      shipping_method: null,
      tracking_number: null,
      tracking_company: null,
      tracking_url: null,
      currency: "INR",
      total_amount: 4500,
      shopify_payment_status: "paid",
      shopify_fulfillment_status: "unfulfilled",
      internal_status: "on_hold",
      is_cancelled: false,
      cancelled_at: null,
      cancel_reason: null,
      priority: "urgent",
      assigned_staff_id: s1,
      assigned_staff_name: staffMembers[0]?.profile?.full_name || "Sasi",
      assigned_at: createdOld,
      last_status_updated_at: createdOld,
      completed_at: null,
      hold_reason_code: "customization_pending",
      hold_reason_notes: "Unit test hold",
      carried_forward_count: 2,
      due_at: hoursAgo(54),
      dispatch_confirmed_by: null,
      dispatch_confirmed_at: null,
      version: 1,
      created_at: createdOld,
      updated_at: createdOld,
      items: [],
    },
    {
      id: "unit-order-2",
      shopify_store_id: "store-1",
      shopify_order_id: "gid://shopify/Order/1002",
      shopify_order_number: "#KC-4087",
      shopify_created_at: createdNew,
      business_date: getIstBusinessDate(createdNew),
      customer_name: "Test Buyer 2",
      customer_email: null,
      customer_phone: null,
      shipping_address: {},
      shipping_method: null,
      tracking_number: null,
      tracking_company: null,
      tracking_url: null,
      currency: "INR",
      total_amount: 2100,
      shopify_payment_status: "paid",
      shopify_fulfillment_status: "fulfilled",
      internal_status: "completed",
      is_cancelled: false,
      cancelled_at: null,
      cancel_reason: null,
      priority: "normal",
      assigned_staff_id: s2,
      assigned_staff_name: staffMembers[1]?.profile?.full_name || "Nithiya",
      assigned_at: createdNew,
      last_status_updated_at: createdNew,
      completed_at: createdNew,
      hold_reason_code: null,
      hold_reason_notes: null,
      carried_forward_count: 0,
      due_at: createdNew,
      dispatch_confirmed_by: null,
      dispatch_confirmed_at: null,
      version: 1,
      created_at: createdNew,
      updated_at: createdNew,
      items: [],
    },
    {
      id: "unit-order-3",
      shopify_store_id: "store-1",
      shopify_order_id: "gid://shopify/Order/1003",
      shopify_order_number: "#KC-4097",
      shopify_created_at: createdOld,
      business_date: getIstBusinessDate(createdOld),
      customer_name: "Cancelled Buyer",
      customer_email: null,
      customer_phone: null,
      shipping_address: {},
      shipping_method: null,
      tracking_number: null,
      tracking_company: null,
      tracking_url: null,
      currency: "INR",
      total_amount: 1200,
      shopify_payment_status: "refunded",
      shopify_fulfillment_status: "restocked",
      internal_status: "unassigned",
      is_cancelled: true,
      cancelled_at: createdNew,
      cancel_reason: "CUSTOMER",
      priority: "low",
      assigned_staff_id: null,
      assigned_staff_name: null,
      assigned_at: null,
      last_status_updated_at: createdOld,
      completed_at: null,
      hold_reason_code: null,
      hold_reason_notes: null,
      carried_forward_count: 0,
      due_at: createdOld,
      dispatch_confirmed_by: null,
      dispatch_confirmed_at: null,
      version: 1,
      created_at: createdOld,
      updated_at: createdOld,
      items: [],
    },
  ];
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
