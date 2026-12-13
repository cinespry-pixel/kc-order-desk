-- =============================================================================
-- KC WORKSPACE — 0007 Enterprise Omnichannel Marketing OS (Additive Migration)
-- Preserves all existing KC Order Desk tables, triggers, and RLS policies.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.marketing_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopify_customer_id text UNIQUE,
  full_name text NOT NULL,
  email text,
  phone_e164 text,
  instagram_handle text,
  branch text NOT NULL DEFAULT 'Main Flagship',
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ta', 'hi', 'tanglish')),
  preferred_channel text NOT NULL DEFAULT 'whatsapp' CHECK (preferred_channel IN ('whatsapp', 'instagram', 'email', 'sms', 'voice')),
  tags text[] NOT NULL DEFAULT '{}',
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  lifecycle_stage text NOT NULL DEFAULT 'lead' CHECK (lifecycle_stage IN ('lead', 'new_customer', 'repeat', 'vip', 'at_risk', 'inactive')),
  lead_score integer NOT NULL DEFAULT 10,
  total_orders integer NOT NULL DEFAULT 0,
  total_spent numeric(12, 2) NOT NULL DEFAULT 0,
  last_order_at timestamptz,
  whatsapp_opt_in boolean NOT NULL DEFAULT false,
  email_opt_in boolean NOT NULL DEFAULT false,
  sms_opt_in boolean NOT NULL DEFAULT false,
  voice_opt_in boolean NOT NULL DEFAULT false,
  suppressed boolean NOT NULL DEFAULT false,
  consent_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mkt_contacts_phone ON public.marketing_contacts(phone_e164);
CREATE INDEX IF NOT EXISTS idx_mkt_contacts_email ON public.marketing_contacts(email);
CREATE INDEX IF NOT EXISTS idx_mkt_contacts_stage ON public.marketing_contacts(lifecycle_stage, total_spent DESC);

CREATE TABLE IF NOT EXISTS public.marketing_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  filter_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.marketing_contacts(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'instagram', 'email', 'sms', 'voice')),
  external_thread_id text,
  branch text NOT NULL DEFAULT 'Main Flagship',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'resolved', 'archived')),
  mode text NOT NULL DEFAULT 'human' CHECK (mode IN ('ai', 'human')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  labels text[] NOT NULL DEFAULT '{}',
  intent text,
  sla_due_at timestamptz,
  messaging_window_expires_at timestamptz,
  last_customer_message_at timestamptz,
  last_message_preview text,
  unread_count integer NOT NULL DEFAULT 0,
  active_viewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  active_viewer_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mkt_conv_channel_status ON public.marketing_conversations(channel, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.marketing_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.marketing_conversations(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.marketing_contacts(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'instagram', 'email', 'sms', 'voice')),
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound', 'internal_note')),
  sender_type text NOT NULL CHECK (sender_type IN ('customer', 'agent', 'ai', 'system')),
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name text NOT NULL DEFAULT 'System',
  message_type text NOT NULL DEFAULT 'text',
  body text NOT NULL,
  media_url text,
  template_name text,
  external_message_id text,
  delivery_status text NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed')),
  error_message text,
  cost_inr numeric(10, 4) NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mkt_msg_conv_created ON public.marketing_messages(conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.marketing_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'email', 'sms')),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'marketing',
  language text NOT NULL DEFAULT 'en',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'rejected')),
  dlt_template_id text,
  subject text,
  header_text text,
  body text NOT NULL,
  footer_text text,
  buttons jsonb NOT NULL DEFAULT '[]'::jsonb,
  variables jsonb NOT NULL DEFAULT '[]'::jsonb,
  rejection_reason text,
  provider_template_id text,
  sent_count integer NOT NULL DEFAULT 0,
  conversion_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'instagram', 'email', 'sms', 'voice', 'multi')),
  branch text NOT NULL DEFAULT 'All Branches',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'scheduled', 'sending', 'paused', 'completed', 'cancelled', 'failed')),
  segment_id uuid REFERENCES public.marketing_segments(id) ON DELETE SET NULL,
  template_name text,
  subject text,
  body text NOT NULL,
  media_url text,
  cta_url text,
  scheduled_at timestamptz,
  quiet_hours_start text DEFAULT '21:00',
  quiet_hours_end text DEFAULT '09:00',
  frequency_cap_hours integer NOT NULL DEFAULT 24,
  budget_limit_inr numeric(12, 2) NOT NULL DEFAULT 5000,
  estimated_cost_inr numeric(12, 2) NOT NULL DEFAULT 0,
  actual_cost_inr numeric(12, 2) NOT NULL DEFAULT 0,
  recipients_targeted integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  delivered_count integer NOT NULL DEFAULT 0,
  read_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  attributed_revenue_inr numeric(12, 2) NOT NULL DEFAULT 0,
  conversion_count integer NOT NULL DEFAULT 0,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_sandbox boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mkt_campaigns_status ON public.marketing_campaigns(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.marketing_instagram_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  account_handle text NOT NULL DEFAULT '',
  trigger_type text NOT NULL CHECK (trigger_type IN ('comment_keyword', 'any_comment', 'story_reply', 'story_mention', 'dm_first_message', 'dm_keyword')),
  media_id text,
  media_thumbnail_url text,
  media_caption text,
  keywords text[] NOT NULL DEFAULT '{}',
  match_mode text NOT NULL DEFAULT 'contains' CHECK (match_mode IN ('contains', 'exact', 'any')),
  public_reply_text text,
  dm_reply_text text NOT NULL,
  product_id text,
  ai_enabled boolean NOT NULL DEFAULT false,
  languages text[] NOT NULL DEFAULT ARRAY['en', 'ta'],
  working_hours_enabled boolean NOT NULL DEFAULT false,
  working_start_ist text NOT NULL DEFAULT '09:00',
  working_end_ist text NOT NULL DEFAULT '21:00',
  priority integer NOT NULL DEFAULT 10,
  is_active boolean NOT NULL DEFAULT true,
  trigger_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_instagram_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid REFERENCES public.marketing_instagram_rules(id) ON DELETE SET NULL,
  external_event_id text,
  sender_handle text NOT NULL,
  trigger_type text NOT NULL,
  matched_keyword text,
  incoming_text text NOT NULL,
  executed_action text NOT NULL,
  api_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  execution_ms integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'skipped', 'failed')),
  error_reason text,
  retry_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  kind text NOT NULL DEFAULT 'automation' CHECK (kind IN ('automation', 'journey')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused')),
  version integer NOT NULL DEFAULT 1,
  trigger_type text NOT NULL,
  nodes jsonb NOT NULL DEFAULT '[]'::jsonb,
  edges jsonb NOT NULL DEFAULT '[]'::jsonb,
  quiet_hours_enabled boolean NOT NULL DEFAULT true,
  frequency_cap_hours integer NOT NULL DEFAULT 24,
  goal_type text DEFAULT 'order_placed',
  execution_count integer NOT NULL DEFAULT 0,
  conversion_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_flow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.marketing_flows(id) ON DELETE CASCADE,
  flow_version integer NOT NULL DEFAULT 1,
  contact_id uuid REFERENCES public.marketing_contacts(id) ON DELETE SET NULL,
  is_dry_run boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'waiting', 'completed', 'exited', 'failed')),
  trigger_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  step_trace jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.marketing_social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('instagram', 'facebook', 'youtube', 'linkedin')),
  format text NOT NULL DEFAULT 'reel' CHECK (format IN ('image', 'video', 'reel', 'carousel', 'story', 'text')),
  branch text NOT NULL DEFAULT 'All Branches',
  campaign_name text,
  stage text NOT NULL DEFAULT 'idea' CHECK (stage IN ('idea', 'script', 'shoot', 'editing', 'design', 'review', 'approved', 'scheduled', 'published', 'failed')),
  caption text NOT NULL DEFAULT '',
  hashtags text[] NOT NULL DEFAULT '{}',
  language text NOT NULL DEFAULT 'en',
  media_url text,
  thumbnail_url text,
  tracking_url text,
  scheduled_for timestamptz,
  published_url text,
  external_post_id text,
  error_message text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  linked_task_id uuid REFERENCES public.team_tasks(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_voice_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone_number text,
  telephony_provider text NOT NULL DEFAULT 'exotel',
  stt_provider text NOT NULL DEFAULT 'sarvam',
  tts_provider text NOT NULL DEFAULT 'sarvam',
  llm_provider text NOT NULL DEFAULT 'gemini',
  language text NOT NULL DEFAULT 'ta' CHECK (language IN ('ta', 'en', 'hi', 'tanglish')),
  personality text NOT NULL DEFAULT 'Warm South Indian Retail Concierge',
  system_prompt text NOT NULL,
  pronunciation_dict jsonb NOT NULL DEFAULT '{}'::jsonb,
  knowledge_base text NOT NULL DEFAULT '',
  disclosure_text text NOT NULL DEFAULT 'Hello, I am the automated AI assistant from K. Chinnadurai & Co.',
  barge_in_enabled boolean NOT NULL DEFAULT true,
  record_consent_required boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_voice_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid REFERENCES public.marketing_voice_agents(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.marketing_contacts(id) ON DELETE SET NULL,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound', 'outbound')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'ringing', 'in_progress', 'completed', 'failed', 'suppressed')),
  call_purpose text NOT NULL DEFAULT 'cod_confirmation',
  duration_seconds integer NOT NULL DEFAULT 0,
  cost_inr numeric(10, 4) NOT NULL DEFAULT 0,
  sentiment text,
  summary text,
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  latency_ms integer,
  outcome text,
  external_call_id text,
  recording_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_providers (
  provider_key text PRIMARY KEY,
  category text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'unconfigured' CHECK (status IN ('unconfigured', 'configured', 'connected', 'error')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  secrets_encrypted jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  last_error text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_api_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id text NOT NULL,
  category text NOT NULL,
  provider text NOT NULL,
  endpoint text NOT NULL,
  method text NOT NULL DEFAULT 'POST',
  status_code integer,
  duration_ms integer NOT NULL DEFAULT 0,
  request_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  retry_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'retrying', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mkt_api_logs_created ON public.marketing_api_logs(created_at DESC, category);

-- Triggers for updated_at
CREATE TRIGGER trg_mkt_contacts_upd BEFORE UPDATE ON public.marketing_contacts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_segments_upd BEFORE UPDATE ON public.marketing_segments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_conv_upd BEFORE UPDATE ON public.marketing_conversations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_templates_upd BEFORE UPDATE ON public.marketing_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_campaigns_upd BEFORE UPDATE ON public.marketing_campaigns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_ig_rules_upd BEFORE UPDATE ON public.marketing_instagram_rules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_flows_upd BEFORE UPDATE ON public.marketing_flows FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_social_upd BEFORE UPDATE ON public.marketing_social_posts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_voice_agents_upd BEFORE UPDATE ON public.marketing_voice_agents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mkt_providers_upd BEFORE UPDATE ON public.marketing_providers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Strict Row Level Security (Team & Management isolated; secrets never readable by non-admin clients)
ALTER TABLE public.marketing_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_instagram_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_instagram_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_flow_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_voice_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_voice_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_api_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY mkt_contacts_read ON public.marketing_contacts FOR SELECT TO authenticated USING (public.current_user_role() <> 'creative_staff');
CREATE POLICY mkt_contacts_write ON public.marketing_contacts FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_segments_read ON public.marketing_segments FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_segments_write ON public.marketing_segments FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_conv_read ON public.marketing_conversations FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_conv_write ON public.marketing_conversations FOR ALL TO authenticated USING (public.current_user_role() <> 'managing_director') WITH CHECK (public.current_user_role() <> 'managing_director');

CREATE POLICY mkt_msg_read ON public.marketing_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_msg_write ON public.marketing_messages FOR ALL TO authenticated USING (public.current_user_role() <> 'managing_director') WITH CHECK (public.current_user_role() <> 'managing_director');

CREATE POLICY mkt_templates_read ON public.marketing_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_templates_write ON public.marketing_templates FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_campaigns_read ON public.marketing_campaigns FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_campaigns_write ON public.marketing_campaigns FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_ig_rules_read ON public.marketing_instagram_rules FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_ig_rules_write ON public.marketing_instagram_rules FOR ALL TO authenticated USING (public.is_management() OR public.current_user_role() = 'creative_staff') WITH CHECK (public.is_management() OR public.current_user_role() = 'creative_staff');

CREATE POLICY mkt_ig_logs_read ON public.marketing_instagram_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_ig_logs_write ON public.marketing_instagram_logs FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_flows_read ON public.marketing_flows FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_flows_write ON public.marketing_flows FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_flow_runs_read ON public.marketing_flow_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_flow_runs_write ON public.marketing_flow_runs FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

CREATE POLICY mkt_social_read ON public.marketing_social_posts FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_social_write ON public.marketing_social_posts FOR ALL TO authenticated USING (public.current_user_role() <> 'managing_director') WITH CHECK (public.current_user_role() <> 'managing_director');

CREATE POLICY mkt_voice_agents_read ON public.marketing_voice_agents FOR SELECT TO authenticated USING (true);
CREATE POLICY mkt_voice_agents_write ON public.marketing_voice_agents FOR ALL TO authenticated USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY mkt_voice_calls_read ON public.marketing_voice_calls FOR SELECT TO authenticated USING (public.current_user_role() <> 'creative_staff');
CREATE POLICY mkt_voice_calls_write ON public.marketing_voice_calls FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());

-- Secrets strictly readable/writable by Team Lead only via server service role
CREATE POLICY mkt_providers_lead ON public.marketing_providers FOR ALL TO authenticated USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());
CREATE POLICY mkt_api_logs_mgmt ON public.marketing_api_logs FOR SELECT TO authenticated USING (public.is_management());
