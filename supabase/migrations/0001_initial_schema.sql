-- =============================================================================
-- KC ORDER DESK — 0001 Initial Database Schema
-- K. Chinnadurai & Co.
-- UTC stored timestamps; Asia/Kolkata operational business dates.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- ENUMS
-- -----------------------------------------------------------------------------
CREATE TYPE public.app_role AS ENUM ('managing_director', 'team_lead', 'staff');

CREATE TYPE public.shopify_payment_status AS ENUM (
  'pending',
  'authorized',
  'paid',
  'partially_paid',
  'refunded',
  'partially_refunded',
  'voided',
  'expired'
);

CREATE TYPE public.shopify_fulfillment_status AS ENUM (
  'unfulfilled',
  'partial',
  'fulfilled',
  'restocked',
  'on_hold',
  'scheduled'
);

CREATE TYPE public.internal_order_status AS ENUM (
  'unassigned',
  'assigned',
  'processing',
  'packing',
  'ready_to_dispatch',
  'completed',
  'on_hold'
);

CREATE TYPE public.order_priority AS ENUM ('low', 'normal', 'high', 'urgent');

CREATE TYPE public.assignment_type AS ENUM ('auto', 'manual', 'bulk', 'carry_forward');

CREATE TYPE public.notification_status AS ENUM (
  'queued',
  'processing',
  'sent',
  'delivered',
  'read',
  'failed',
  'dry_run'
);

CREATE TYPE public.escalation_trigger_type AS ENUM (
  'pending_24h',
  'pending_48h',
  'pending_72h',
  'stale_staff_update',
  'target_missed',
  'daily_completed'
);

CREATE TYPE public.sync_type AS ENUM ('initial', 'incremental', 'manual', 'webhook_recovery');
CREATE TYPE public.sync_status AS ENUM ('running', 'completed', 'partial', 'failed');
CREATE TYPE public.webhook_provider AS ENUM ('shopify', 'whatsapp');

-- -----------------------------------------------------------------------------
-- 1. ROLES
-- -----------------------------------------------------------------------------
CREATE TABLE public.roles (
  id public.app_role PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. PROFILES (1:1 with auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id public.app_role NOT NULL REFERENCES public.roles(id),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone_e164 text,
  avatar_initials text NOT NULL DEFAULT 'KC',
  is_active boolean NOT NULL DEFAULT true,
  theme_preference text NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role ON public.profiles(role_id);
CREATE INDEX idx_profiles_active ON public.profiles(is_active);

-- -----------------------------------------------------------------------------
-- 3. STAFF MEMBERS
-- -----------------------------------------------------------------------------
CREATE TABLE public.staff_members (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  staff_code text NOT NULL UNIQUE,
  daily_target integer NOT NULL DEFAULT 25 CHECK (daily_target >= 1 AND daily_target <= 500),
  is_available boolean NOT NULL DEFAULT true,
  auto_allocate_enabled boolean NOT NULL DEFAULT true,
  max_concurrent_orders integer NOT NULL DEFAULT 60 CHECK (max_concurrent_orders >= 1),
  shift_start_ist time NOT NULL DEFAULT '09:00:00',
  shift_end_ist time NOT NULL DEFAULT '18:30:00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 4. SHOPIFY STORES
-- -----------------------------------------------------------------------------
CREATE TABLE public.shopify_stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_name text NOT NULL,
  shop_domain text NOT NULL UNIQUE,
  api_version text NOT NULL DEFAULT '2025-01',
  is_primary boolean NOT NULL DEFAULT true,
  is_connected boolean NOT NULL DEFAULT false,
  last_sync_at timestamptz,
  last_order_cursor text,
  last_health_check_at timestamptz,
  last_health_status text DEFAULT 'unconfigured',
  webhook_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. PENDING REASONS
-- -----------------------------------------------------------------------------
CREATE TABLE public.pending_reasons (
  code text PRIMARY KEY,
  label text NOT NULL,
  description text,
  requires_notes boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 6. ORDERS
-- -----------------------------------------------------------------------------
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopify_store_id uuid REFERENCES public.shopify_stores(id) ON DELETE SET NULL,
  shopify_order_id text NOT NULL UNIQUE,
  shopify_order_number text NOT NULL,
  shopify_created_at timestamptz NOT NULL,
  business_date date NOT NULL,
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text,
  shipping_address jsonb DEFAULT '{}'::jsonb,
  shipping_method text,
  tracking_number text,
  tracking_company text,
  tracking_url text,
  currency text NOT NULL DEFAULT 'INR',
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  shopify_payment_status public.shopify_payment_status NOT NULL DEFAULT 'pending',
  shopify_fulfillment_status public.shopify_fulfillment_status NOT NULL DEFAULT 'unfulfilled',
  internal_status public.internal_order_status NOT NULL DEFAULT 'unassigned',
  is_cancelled boolean NOT NULL DEFAULT false,
  cancelled_at timestamptz,
  cancel_reason text,
  priority public.order_priority NOT NULL DEFAULT 'normal',
  assigned_staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  assigned_at timestamptz,
  last_status_updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  hold_reason_code text REFERENCES public.pending_reasons(code),
  hold_reason_notes text,
  carried_forward_count integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL,
  dispatch_confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  dispatch_confirmed_at timestamptz,
  shopify_raw_updated_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_hold_reason_required CHECK (
    internal_status <> 'on_hold' OR hold_reason_code IS NOT NULL
  )
);

CREATE INDEX idx_orders_business_date ON public.orders(business_date);
CREATE INDEX idx_orders_internal_status ON public.orders(internal_status);
CREATE INDEX idx_orders_assigned_staff ON public.orders(assigned_staff_id);
CREATE INDEX idx_orders_shopify_created ON public.orders(shopify_created_at ASC);
CREATE INDEX idx_orders_payment_status ON public.orders(shopify_payment_status);
CREATE INDEX idx_orders_fulfillment_status ON public.orders(shopify_fulfillment_status);
CREATE INDEX idx_orders_due_at ON public.orders(due_at);
CREATE INDEX idx_orders_active_queue ON public.orders(internal_status, is_cancelled, shopify_fulfillment_status, shopify_created_at);

-- -----------------------------------------------------------------------------
-- 7. ORDER ITEMS
-- -----------------------------------------------------------------------------
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shopify_line_item_id text NOT NULL,
  product_title text NOT NULL,
  variant_title text,
  sku text,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  fulfilled_quantity integer NOT NULL DEFAULT 0 CHECK (fulfilled_quantity >= 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(order_id, shopify_line_item_id)
);

CREATE INDEX idx_order_items_order ON public.order_items(order_id);

-- -----------------------------------------------------------------------------
-- 8. ORDER ASSIGNMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE public.order_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assignment_type public.assignment_type NOT NULL DEFAULT 'auto',
  business_date date NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz
);

CREATE UNIQUE INDEX idx_one_active_assignment_per_order
  ON public.order_assignments(order_id) WHERE is_active = true;
CREATE INDEX idx_order_assignments_staff_date
  ON public.order_assignments(staff_id, business_date);

-- -----------------------------------------------------------------------------
-- 9. ORDER STATUS HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  previous_status public.internal_order_status,
  new_status public.internal_order_status NOT NULL,
  hold_reason_code text REFERENCES public.pending_reasons(code),
  notes text,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_status_history_order ON public.order_status_history(order_id, changed_at DESC);

-- -----------------------------------------------------------------------------
-- 10. INTERNAL NOTES
-- -----------------------------------------------------------------------------
CREATE TABLE public.internal_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) > 0),
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_internal_notes_order ON public.internal_notes(order_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. DAILY TARGETS
-- -----------------------------------------------------------------------------
CREATE TABLE public.daily_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_date date NOT NULL,
  staff_id uuid REFERENCES public.staff_members(id) ON DELETE CASCADE,
  target_orders integer NOT NULL CHECK (target_orders >= 0),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(business_date, staff_id)
);

CREATE INDEX idx_daily_targets_date ON public.daily_targets(business_date);

-- -----------------------------------------------------------------------------
-- 12. NOTIFICATION RECIPIENTS
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  role_label text NOT NULL,
  display_name text NOT NULL,
  phone_e164 text NOT NULL,
  opted_in boolean NOT NULL DEFAULT true,
  opted_in_at timestamptz DEFAULT now(),
  receives_management_reports boolean NOT NULL DEFAULT false,
  receives_staff_reminders boolean NOT NULL DEFAULT false,
  receives_escalations boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 13. NOTIFICATION TEMPLATES
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL UNIQUE,
  meta_template_name text NOT NULL,
  language_code text NOT NULL DEFAULT 'en',
  category text NOT NULL DEFAULT 'UTILITY',
  variable_mapping jsonb NOT NULL DEFAULT '[]'::jsonb,
  body_preview text NOT NULL,
  is_approved boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 14. NOTIFICATION SCHEDULES
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_key text NOT NULL UNIQUE,
  label text NOT NULL,
  ist_time time NOT NULL,
  cron_expression text NOT NULL,
  report_type text NOT NULL,
  target_audience text NOT NULL CHECK (target_audience IN ('management', 'staff', 'all')),
  template_id uuid REFERENCES public.notification_templates(id) ON DELETE SET NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  last_run_business_date date,
  last_run_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 15. NOTIFICATION QUEUE
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  recipient_id uuid NOT NULL REFERENCES public.notification_recipients(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.notification_templates(id) ON DELETE SET NULL,
  report_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  rendered_text text NOT NULL,
  status public.notification_status NOT NULL DEFAULT 'queued',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 4,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  meta_message_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notification_queue_status_retry
  ON public.notification_queue(status, next_retry_at)
  WHERE status IN ('queued', 'failed');
CREATE INDEX idx_notification_queue_meta_id ON public.notification_queue(meta_message_id);

-- -----------------------------------------------------------------------------
-- 16. NOTIFICATION LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid REFERENCES public.notification_queue(id) ON DELETE SET NULL,
  recipient_id uuid REFERENCES public.notification_recipients(id) ON DELETE SET NULL,
  meta_message_id text,
  event_status text NOT NULL,
  raw_payload jsonb DEFAULT '{}'::jsonb,
  logged_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notification_logs_queue ON public.notification_logs(queue_id, logged_at DESC);

-- -----------------------------------------------------------------------------
-- 17. ESCALATION RULES
-- -----------------------------------------------------------------------------
CREATE TABLE public.escalation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key text NOT NULL UNIQUE,
  label text NOT NULL,
  trigger_type public.escalation_trigger_type NOT NULL,
  threshold_hours integer NOT NULL DEFAULT 24 CHECK (threshold_hours >= 0),
  cooldown_hours integer NOT NULL DEFAULT 12 CHECK (cooldown_hours >= 1),
  notify_roles public.app_role[] NOT NULL DEFAULT ARRAY['team_lead']::public.app_role[],
  exclude_on_hold boolean NOT NULL DEFAULT false,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 18. ESCALATION HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE public.escalation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  rule_id uuid NOT NULL REFERENCES public.escalation_rules(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  notified_roles public.app_role[] NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  triggered_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX idx_escalation_history_triggered ON public.escalation_history(triggered_at DESC);

-- -----------------------------------------------------------------------------
-- 19. WEBHOOK EVENTS
-- -----------------------------------------------------------------------------
CREATE TABLE public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider public.webhook_provider NOT NULL,
  external_event_id text,
  topic text NOT NULL,
  signature_valid boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed boolean NOT NULL DEFAULT false,
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE(provider, external_event_id)
);

CREATE INDEX idx_webhook_events_provider_received ON public.webhook_events(provider, received_at DESC);

-- -----------------------------------------------------------------------------
-- 20. SYNC LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE public.sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES public.shopify_stores(id) ON DELETE CASCADE,
  sync_type public.sync_type NOT NULL,
  status public.sync_status NOT NULL DEFAULT 'running',
  orders_fetched integer NOT NULL DEFAULT 0,
  orders_upserted integer NOT NULL DEFAULT 0,
  cursor_before text,
  cursor_after text,
  error_details jsonb,
  triggered_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX idx_sync_logs_started ON public.sync_logs(started_at DESC);

-- -----------------------------------------------------------------------------
-- 21. AUDIT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

-- -----------------------------------------------------------------------------
-- 22. APPLICATION SETTINGS
-- -----------------------------------------------------------------------------
CREATE TABLE public.application_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
