-- KC Workspace AI Intelligence OS Migration (Additive, Backward-Compatible)
-- Creates Knowledge Base (RAG + pgvector-compatible chunks), Per-User Isolated Conversations & Memories,
-- Proactive Insights, AI Action Audit Logs, and Provider Usage Telemetry.

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.ai_knowledge_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  collection text NOT NULL DEFAULT 'custom_knowledge',
  source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'file', 'url', 'workspace', 'builtin')),
  source_ref text,
  content text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  allowed_roles text[] NOT NULL DEFAULT ARRAY['managing_director','team_lead','ecommerce_manager','staff','creative_staff'],
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  chunk_count integer NOT NULL DEFAULT 0,
  last_indexed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_kdocs_collection ON public.ai_knowledge_documents(collection, is_active);

CREATE TABLE IF NOT EXISTS public.ai_knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.ai_knowledge_documents(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  token_estimate integer NOT NULL DEFAULT 0,
  embedding_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_kchunks_doc ON public.ai_knowledge_chunks(document_id, chunk_index);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Chat',
  summary text,
  is_pinned boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  is_temporary boolean NOT NULL DEFAULT false,
  personality text NOT NULL DEFAULT 'auto_adaptive',
  preferred_model text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON public.ai_conversations(user_id, is_archived, is_pinned, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  engine text,
  model text,
  intent text,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  action_preview jsonb,
  follow_ups jsonb NOT NULL DEFAULT '[]'::jsonb,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  latency_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON public.ai_messages(conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.ai_user_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  memory_key text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'preference',
  approved boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, memory_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_mem_user ON public.ai_user_memories(user_id);

CREATE TABLE IF NOT EXISTS public.ai_insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  severity text NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'critical')),
  title text NOT NULL,
  detail text NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  target_route text,
  allowed_roles text[] NOT NULL DEFAULT ARRAY['managing_director','team_lead','ecommerce_manager'],
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'snoozed', 'dismissed')),
  snoozed_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider text NOT NULL,
  model text NOT NULL,
  intent text,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  latency_ms integer NOT NULL DEFAULT 0,
  tool_duration_ms integer NOT NULL DEFAULT 0,
  tools_count integer NOT NULL DEFAULT 0,
  estimated_cost_usd numeric(10,6) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'rate_limited', 'error', 'fallback')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON public.ai_usage_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_action_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('previewed', 'confirmed', 'rejected', 'failed')),
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row Level Security across all AI tables
ALTER TABLE public.ai_knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_user_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_action_audit ENABLE ROW LEVEL SECURITY;

-- Policies: Strict per-user isolation on conversations & memories; RBAC on Knowledge, Insights & Usage
CREATE POLICY "ai_conv_owner_all" ON public.ai_conversations FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "ai_msg_owner_all" ON public.ai_messages FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "ai_mem_owner_all" ON public.ai_user_memories FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "ai_action_owner_read" ON public.ai_action_audit FOR SELECT USING (auth.uid() = user_id OR public.is_management());

CREATE POLICY "ai_kdocs_read" ON public.ai_knowledge_documents FOR SELECT USING (public.current_user_role()::text = ANY(allowed_roles) OR public.is_management());
CREATE POLICY "ai_kdocs_mgmt" ON public.ai_knowledge_documents FOR ALL USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());
CREATE POLICY "ai_kchunks_read" ON public.ai_knowledge_chunks FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "ai_insights_read" ON public.ai_insights FOR SELECT USING (public.current_user_role()::text = ANY(allowed_roles) OR public.is_management());
CREATE POLICY "ai_usage_mgmt" ON public.ai_usage_logs FOR SELECT USING (auth.uid() = user_id OR public.is_management());

DROP TRIGGER IF EXISTS trg_ai_kdocs_upd ON public.ai_knowledge_documents;
CREATE TRIGGER trg_ai_kdocs_upd BEFORE UPDATE ON public.ai_knowledge_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_conv_upd ON public.ai_conversations;
CREATE TRIGGER trg_ai_conv_upd BEFORE UPDATE ON public.ai_conversations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_mem_upd ON public.ai_user_memories;
CREATE TRIGGER trg_ai_mem_upd BEFORE UPDATE ON public.ai_user_memories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
