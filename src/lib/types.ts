export type UserRole =
  | "managing_director"
  | "team_lead"
  | "ecommerce_manager"
  | "staff"
  | "creative_staff";

export type ShopifyPaymentStatus =
  | "pending"
  | "authorized"
  | "paid"
  | "partially_paid"
  | "refunded"
  | "partially_refunded"
  | "voided"
  | "expired";

export type ShopifyFulfillmentStatus =
  | "unfulfilled"
  | "partial"
  | "fulfilled"
  | "restocked"
  | "on_hold"
  | "scheduled";

export type InternalOrderStatus =
  | "unassigned"
  | "assigned"
  | "processing"
  | "packing"
  | "ready_to_dispatch"
  | "completed"
  | "on_hold";

export type OrderPriority = "low" | "normal" | "high" | "urgent";

export type HoldReasonCode =
  | "stock_unavailable"
  | "customer_confirmation_pending"
  | "customization_pending"
  | "payment_pending"
  | "courier_issue"
  | "other_reason";

export type ThemePreference = "light" | "dark" | "system";

export interface Profile {
  id: string;
  role_id: UserRole;
  full_name: string;
  job_title?: string;
  email: string;
  phone_e164: string | null;
  avatar_initials: string;
  is_active: boolean;
  theme_preference: ThemePreference;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffMember {
  id: string;
  staff_code: string;
  daily_target: number;
  is_available: boolean;
  auto_allocate_enabled: boolean;
  max_concurrent_orders: number;
  shift_start_ist: string;
  shift_end_ist: string;
  profile?: Profile;
}

export interface OrderItem {
  id: string;
  order_id: string;
  shopify_line_item_id: string;
  product_title: string;
  variant_title: string | null;
  sku: string | null;
  quantity: number;
  fulfilled_quantity: number;
  unit_price: number;
  image_url: string | null;
}

export interface ShippingAddress {
  address1?: string;
  address2?: string;
  city?: string;
  province?: string;
  zip?: string;
  country?: string;
}

export interface Order {
  id: string;
  shopify_store_id: string | null;
  shopify_order_id: string;
  shopify_order_number: string;
  shopify_created_at: string;
  business_date: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  shipping_address: ShippingAddress;
  shipping_method: string | null;
  tracking_number: string | null;
  tracking_company: string | null;
  tracking_url: string | null;
  paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  partial_payment_method?: string | null;
  pg_transaction_id?: string | null;
  currency: string;
  total_amount: number;
  shopify_payment_status: ShopifyPaymentStatus;
  shopify_fulfillment_status: ShopifyFulfillmentStatus;
  internal_status: InternalOrderStatus;
  is_cancelled: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  priority: OrderPriority;
  assigned_staff_id: string | null;
  assigned_staff_name?: string | null;
  assigned_at: string | null;
  last_status_updated_at: string;
  completed_at: string | null;
  hold_reason_code: HoldReasonCode | null;
  hold_reason_notes: string | null;
  carried_forward_count: number;
  due_at: string;
  dispatch_confirmed_by: string | null;
  dispatch_confirmed_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  changed_by: string | null;
  changed_by_name?: string;
  previous_status: InternalOrderStatus | null;
  new_status: InternalOrderStatus;
  hold_reason_code: HoldReasonCode | null;
  notes: string | null;
  changed_at: string;
}

export interface InternalNote {
  id: string;
  order_id: string;
  author_id: string;
  author_name?: string;
  body: string;
  is_pinned: boolean;
  created_at: string;
}

export interface PendingReason {
  code: HoldReasonCode;
  label: string;
  description: string;
  requires_notes: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface ShopifyStore {
  id: string;
  store_name: string;
  shop_domain: string;
  api_version: string;
  is_primary: boolean;
  is_connected: boolean;
  last_sync_at: string | null;
  last_order_cursor: string | null;
  last_health_check_at: string | null;
  last_health_status: string;
  webhook_verified: boolean;
  auth_mode?: "client_credentials" | "oauth" | "direct_token";
  has_admin_token?: boolean;
  has_client_id?: boolean;
  has_client_secret?: boolean;
  has_webhook_secret?: boolean;
  token_expires_at?: string | null;
  auto_live_sync?: boolean;
  sync_interval_seconds?: number;
}

export interface SyncLog {
  id: string;
  store_id: string | null;
  sync_type: "initial" | "incremental" | "manual" | "webhook_recovery";
  status: "running" | "completed" | "partial" | "failed";
  orders_fetched: number;
  orders_upserted: number;
  cursor_before: string | null;
  cursor_after: string | null;
  error_details: Record<string, unknown> | null;
  triggered_by: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface WebhookEvent {
  id: string;
  provider: "shopify" | "whatsapp";
  external_event_id: string | null;
  topic: string;
  signature_valid: boolean;
  payload: Record<string, unknown>;
  processed: boolean;
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
}

export interface NotificationRecipient {
  id: string;
  profile_id: string | null;
  role_label: string;
  display_name: string;
  phone_e164: string;
  opted_in: boolean;
  opted_in_at: string | null;
  receives_management_reports: boolean;
  receives_staff_reminders: boolean;
  receives_escalations: boolean;
  is_active: boolean;
}

export interface NotificationTemplate {
  id: string;
  template_key: string;
  meta_template_name: string;
  language_code: string;
  category: string;
  variable_mapping: string[];
  body_preview: string;
  is_approved: boolean;
  is_active: boolean;
}

export interface NotificationSchedule {
  id: string;
  schedule_key: string;
  label: string;
  ist_time: string;
  cron_expression: string;
  report_type: string;
  target_audience: "management" | "staff" | "all";
  is_enabled: boolean;
  last_run_at: string | null;
  last_run_business_date: string | null;
  last_run_status: string | null;
}

export interface NotificationQueueItem {
  id: string;
  idempotency_key: string;
  recipient_id: string;
  recipient_name?: string;
  recipient_phone?: string;
  template_id: string | null;
  report_type: string;
  payload: Record<string, unknown>;
  rendered_text: string;
  status: "queued" | "processing" | "sent" | "delivered" | "read" | "failed" | "dry_run";
  attempts: number;
  max_attempts: number;
  next_retry_at: string;
  scheduled_for: string;
  sent_at: string | null;
  meta_message_id: string | null;
  last_error: string | null;
  created_at: string;
}

export interface EscalationRule {
  id: string;
  rule_key: string;
  label: string;
  trigger_type:
    | "pending_24h"
    | "pending_48h"
    | "pending_72h"
    | "stale_staff_update"
    | "target_missed"
    | "daily_completed";
  threshold_hours: number;
  cooldown_hours: number;
  notify_roles: UserRole[];
  exclude_on_hold: boolean;
  is_enabled: boolean;
}

export interface EscalationHistoryItem {
  id: string;
  idempotency_key: string;
  rule_id: string;
  rule_label?: string;
  order_id: string | null;
  order_number?: string | null;
  staff_id: string | null;
  staff_name?: string | null;
  notified_roles: UserRole[];
  summary: string;
  triggered_at: string;
  resolved_at: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name?: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ApplicationSettings {
  company_profile: {
    company_name: string;
    desk_name: string;
    timezone: string;
    paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  partial_payment_method?: string | null;
  pg_transaction_id?: string | null;
  currency: string;
  };
  working_calendar: {
    working_days: number[];
    start_ist: string;
    end_ist: string;
    holidays: string[];
  };
  allocation_config: {
    auto_allocate_enabled: boolean;
    strategy: "balanced_oldest_first";
    carry_forward_enabled: boolean;
    preserve_incomplete_assignments: boolean;
    max_batch_size: number;
  };
  whatsapp_config: {
    dry_run: boolean;
    api_version: string;
    max_retries: number;
    phone_number_id?: string;
    business_account_id?: string;
    has_access_token?: boolean;
    has_app_secret?: boolean;
    has_verify_token?: boolean;
    last_verified_at?: string | null;
    last_verified_status?: string | null;
  };
}

export interface StaffPerformanceRow {
  staff_id: string;
  staff_code: string;
  full_name: string;
  is_available: boolean;
  daily_target: number;
  assigned_total: number;
  completed_count: number;
  remaining_count: number;
  overdue_count: number;
  on_hold_count: number;
  completion_pct: number;
  avg_processing_hours: number;
}

export interface DashboardMetrics {
  business_date_ist: string;
  paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  partial_payment_method?: string | null;
  pg_transaction_id?: string | null;
  currency: string;
  total_orders: number;
  active_orders: number;
  cancelled_orders: number;
  total_order_value: number;
  average_order_value: number;
  todays_new_orders: number;
  todays_order_value: number;
  paid_order_value: number;
  pending_order_value: number;
  unfulfilled_order_value: number;
  previous_pending_orders: number;
  unfulfilled_orders: number;
  partially_fulfilled_orders: number;
  payment_pending_orders: number;
  fulfilled_today: number;
  completed_today_internal: number;
  overdue_orders: number;
  on_hold_orders: number;
  remaining_daily_workload: number;
  daily_completion_pct: number;
  staff_performance: StaffPerformanceRow[];
  aging_buckets: Array<{ bucket: string; count: number }>;
  fulfillment_trends: Array<{ date: string; label: string; new_orders: number; completed: number; pending: number }>;
  pending_reason_breakdown: Array<{ code: string; label: string; count: number }>;
  priority_orders: Order[];
  recent_activity: AuditLog[];
  integration_health: {
    shopify_connected: boolean;
    shopify_last_sync: string | null;
    shopify_status: string;
    whatsapp_configured: boolean;
    whatsapp_dry_run: boolean;
    queue_pending: number;
    queue_failed: number;
  };
}

export interface SessionContext {
  user: Profile;
  staffProfile: StaffMember | null;
  isDevFixture: boolean;
}

export type TaskStatus = "todo" | "in_progress" | "in_review" | "changes_needed" | "completed";
export type TaskCategory = "video_editing" | "camera_shoot" | "ecommerce_ops" | "content_design" | "general";

export interface TeamTask {
  id: string;
  title: string;
  description: string | null;
  category: TaskCategory;
  priority: OrderPriority;
  status: TaskStatus;
  assigned_to: string;
  assigned_to_name?: string;
  assigned_to_title?: string;
  assigned_by: string | null;
  assigned_by_name?: string;
  due_at: string | null;
  reference_url: string | null;
  update_requested: boolean;
  update_request_note: string | null;
  update_requested_by: string | null;
  update_requested_by_name?: string | null;
  update_requested_at: string | null;
  last_update_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskUpdateItem {
  id: string;
  task_id: string;
  author_id: string;
  author_name?: string;
  kind: "update_request" | "progress_update" | "status_change";
  message: string;
  deliverable_url: string | null;
  created_at: string;
}

export interface AttendanceSession {
  id: string;
  user_id: string;
  user_name?: string;
  job_title?: string;
  role_id?: UserRole;
  business_date: string;
  login_at: string;
  logout_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
}

export type ContentStage =
  | "idea"
  | "scripting"
  | "shooting"
  | "editing"
  | "review"
  | "approved"
  | "published";

export interface ContentReferenceLink {
  label: string;
  url: string;
}

export interface ContentIdea {
  id: string;
  title: string;
  format: string;
  platform: string;
  stage: ContentStage;
  brief: string;
  reference_links: ContentReferenceLink[];
  shoot_owner_id: string | null;
  shoot_owner_name?: string | null;
  edit_owner_id: string | null;
  edit_owner_name?: string | null;
  manager_id: string | null;
  manager_name?: string | null;
  created_by: string;
  created_by_name?: string;
  target_publish_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContentComment {
  id: string;
  idea_id: string;
  author_id: string;
  author_name?: string;
  author_title?: string;
  body: string;
  reference_url: string | null;
  created_at: string;
}

export interface ChatAttachment {
  name: string;
  type: string;
  data_url: string;
}

export interface ChatReplyRef {
  id: string;
  sender_name: string;
  body: string;
}

export interface ChatMessage {
  id: string;
  channel_key: string;
  recipient_id: string | null;
  sender_id: string;
  sender_name?: string;
  sender_title?: string;
  sender_initials?: string;
  body: string;
  reference_url: string | null;
  created_at: string;
  edited_at?: string | null;
  is_pinned?: boolean;
  reply_to?: ChatReplyRef | null;
  reactions?: Record<string, string[]>;
  attachment?: ChatAttachment | null;
}

export interface InstagramAccountStats {
  username: string;
  ig_user_id: string;
  has_access_token: boolean;
  display_name: string | null;
  profile_picture_url: string | null;
  followers_count: number | null;
  previous_followers_count: number | null;
  follows_count: number | null;
  media_count: number | null;
  source: "graph_api" | "public_profile" | "manual" | "unconfigured";
  auto_refresh: boolean;
  last_synced_at: string | null;
  last_error: string | null;
}

export interface StorefrontProductVariant {
  id: string;
  title: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  available_for_sale: boolean;
  inventory_quantity: number | null;
}

export interface StorefrontProduct {
  id: string;
  handle: string;
  title: string;
  description: string;
  product_type: string;
  tags: string[];
  image_url: string | null;
  paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  partial_payment_method?: string | null;
  pg_transaction_id?: string | null;
  currency: string;
  price_min: number;
  available_for_sale: boolean;
  variants: StorefrontProductVariant[];
  source: "shopify" | "curated";
}

export interface CustomerAppBanner {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta_label: string;
  collection_tag: string;
  image_url: string | null;
  is_active: boolean;
}

export interface CustomerAppSection {
  id: string;
  type: "announcement" | "hero" | "collections" | "catalog" | "tracker" | "trust_strip";
  label: string;
  is_visible: boolean;
}

export interface CustomerAppConfig {
  config_version: number;
  updated_at: string;
  brand_name: string;
  brand_tagline: string;
  announcement_enabled: boolean;
  announcement_text: string;
  accent_color: string;
  hero_tone: "editorial" | "obsidian" | "ivory";
  corner_style: "soft" | "balanced";
  whatsapp_support_number: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  show_prices: boolean;
  allow_cod_orders: boolean;
  allow_whatsapp_checkout: boolean;
  min_shell_version: string;
  collections: string[];
  banners: CustomerAppBanner[];
  sections: CustomerAppSection[];
  curated_products: StorefrontProduct[];
}

export interface CustomerOrderStatusView {
  order_number: string;
  created_at: string;
  paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  partial_payment_method?: string | null;
  pg_transaction_id?: string | null;
  currency: string;
  total_amount: number;
  payment_status: ShopifyPaymentStatus;
  fulfillment_status: ShopifyFulfillmentStatus;
  internal_status: InternalOrderStatus;
  is_cancelled: boolean;
  tracking_number: string | null;
  tracking_company: string | null;
  tracking_url: string | null;
  customer_name: string;
  shipping_city: string | null;
  items: Array<{
    title: string;
    variant_title: string | null;
    quantity: number;
    unit_price: number;
    image_url: string | null;
  }>;
}
