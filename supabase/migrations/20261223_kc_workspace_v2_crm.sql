-- =============================================================================
-- KC Workspace 2.0 — Phase 1: Unified CRM, Support & Team Accountability
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crm_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (
    channel IN ('whatsapp','instagram_dm','instagram_comment','gmail','sms','phone','youtube_comment')
  ),
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  customer_handle TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (
    status IN ('new','awaiting_customer','needs_attention','follow_up','resolved')
  ),
  unread_count INTEGER NOT NULL DEFAULT 0,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  follow_up_at TIMESTAMPTZ,
  last_message_preview TEXT NOT NULL DEFAULT '',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_inbound_at TIMESTAMPTZ,
  first_response_at TIMESTAMPTZ,
  first_response_ms BIGINT,
  last_responded_by_id TEXT,
  last_responded_by_name TEXT,
  ai_handled BOOLEAN NOT NULL DEFAULT false,
  requires_human_approval BOOLEAN NOT NULL DEFAULT false,
  intent TEXT,
  sentiment TEXT,
  summary TEXT,
  is_missed_call BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_conversations_channel ON public.crm_conversations(channel);
CREATE INDEX IF NOT EXISTS idx_crm_conversations_status ON public.crm_conversations(status);
CREATE INDEX IF NOT EXISTS idx_crm_conversations_phone ON public.crm_conversations(customer_phone);

CREATE TABLE IF NOT EXISTS public.crm_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.crm_conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound','internal_note')),
  sender_type TEXT NOT NULL CHECK (sender_type IN ('customer','staff','ai')),
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  text TEXT NOT NULL,
  channel TEXT NOT NULL,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.crm_conversation_locks (
  conversation_id UUID PRIMARY KEY REFERENCES public.crm_conversations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS public.crm_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('staff','ai','system')),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  conversation_id UUID,
  channel TEXT,
  action TEXT NOT NULL,
  details TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_key_ist TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_crm_activity_actor ON public.crm_activity_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_crm_activity_date ON public.crm_activity_logs(date_key_ist);

CREATE OR REPLACE FUNCTION public.prevent_crm_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'crm_activity_logs is immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_crm_activity_immutable ON public.crm_activity_logs;
CREATE TRIGGER trg_crm_activity_immutable
  BEFORE UPDATE OR DELETE ON public.crm_activity_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_crm_audit_mutation();
