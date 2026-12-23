-- =============================================================================
-- K. Chinnadurai & Co. Order & Dispatch Operations Upgrade (Production Schema)
-- Mirrors src/lib/ops-store.ts for PostgreSQL / Supabase deployment.
-- NO order assignment / allocation columns included by design.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ops_staff_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  title TEXT NOT NULL DEFAULT 'Order Operations',
  is_active BOOLEAN NOT NULL DEFAULT true,
  password_hash TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ
);

INSERT INTO public.ops_staff_accounts (id, name, email, role, title) VALUES
  ('staff-admin', 'Team Lead / Admin', 'admin@kchinnaduraiandco.com', 'admin', 'Team Lead / Administrator'),
  ('staff-iswarya', 'Iswarya', 'iswarya@kchinnaduraiandco.com', 'staff', 'Order Operations'),
  ('staff-nithiya', 'Nithiya', 'nithiya@kchinnaduraiandco.com', 'staff', 'Order Operations'),
  ('staff-sasi', 'Sasi', 'sasi@kchinnaduraiandco.com', 'staff', 'Dispatch & Shipping'),
  ('staff-kumutha', 'Kumutha', 'kumutha@kchinnaduraiandco.com', 'staff', 'Packing & Dispatch')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ops_order_state (
  order_id TEXT PRIMARY KEY,
  order_number TEXT,
  processing_status TEXT NOT NULL DEFAULT 'new_order' CHECK (
    processing_status IN (
      'new_order','verification','ready_to_pack','packing','packed',
      'ready_to_dispatch','indiapost_booked','dispatched','in_transit','delivered',
      'on_hold','payment_pending','address_issue','customer_confirmation_required',
      'cancelled','returned','delivery_failed'
    )
  ),
  packed_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  customization_verified BOOLEAN NOT NULL DEFAULT false,
  notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  barcodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  shopify_fulfill_pending_retry BOOLEAN NOT NULL DEFAULT false,
  shopify_fulfill_error TEXT,
  last_processed_by_id TEXT,
  last_processed_by_name TEXT,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ops_order_locks (
  order_id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('kc_workspace','shopify_admin','system')),
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ops_order_locks_expires_at ON public.ops_order_locks(expires_at);

CREATE TABLE IF NOT EXISTS public.ops_shipment_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  barcode_no TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ops_failed_shopify_retries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  barcode_no TEXT NOT NULL,
  tracking_url TEXT,
  error_message TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, barcode_no)
);

-- Immutable append-only audit log
CREATE TABLE IF NOT EXISTS public.ops_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  is_system BOOLEAN NOT NULL DEFAULT false,
  order_id TEXT,
  order_number TEXT,
  action TEXT NOT NULL,
  stage_completed TEXT,
  previous_value TEXT,
  updated_value TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_key_ist TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('kc_workspace','shopify_admin','system')),
  shipment_ref TEXT,
  status TEXT NOT NULL CHECK (status IN ('success','failure')),
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_ops_activity_order_id ON public.ops_activity_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_ops_activity_staff_id ON public.ops_activity_logs(staff_id);
CREATE INDEX IF NOT EXISTS idx_ops_activity_date_ist ON public.ops_activity_logs(date_key_ist);

-- Prevent ANY update or delete on immutable staff activity logs
CREATE OR REPLACE FUNCTION public.prevent_ops_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ops_activity_logs is immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ops_activity_immutable ON public.ops_activity_logs;
CREATE TRIGGER trg_ops_activity_immutable
  BEFORE UPDATE OR DELETE ON public.ops_activity_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_ops_audit_mutation();
