-- =============================================================================
-- KC LIVE AI 2.0 — 0009 Gemini-First AI Engine, Provider Diagnostics & RAG V2
-- Backward-compatible additive migration preserving existing records & tables.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ai_provider_configs (
  provider_key text PRIMARY KEY,
  display_name text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  is_backup_enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'not_configured' CHECK (
    status IN (
      'not_configured',
      'key_saved',
      'verifying',
      'connected_tested',
      'invalid_api_key',
      'model_unavailable',
      'quota_exceeded',
      'permission_denied',
      'connection_failed'
    )
  ),
  masked_key text,
  secrets_encrypted text,
  default_model text NOT NULL DEFAULT '',
  fast_model text NOT NULL DEFAULT '',
  analysis_model text NOT NULL DEFAULT '',
  multimodal_model text NOT NULL DEFAULT '',
  embedding_model text NOT NULL DEFAULT '',
  discovered_models jsonb NOT NULL DEFAULT '[]'::jsonb,
  config_version integer NOT NULL DEFAULT 1,
  last_verified_at timestamptz,
  last_latency_ms integer,
  last_error_code text,
  last_error text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_diagnostics_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_id text NOT NULL,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider text NOT NULL,
  model text NOT NULL,
  intent text NOT NULL,
  request_status text NOT NULL,
  tool_calls_count integer NOT NULL DEFAULT 0,
  knowledge_hits_count integer NOT NULL DEFAULT 0,
  latency_ms integer NOT NULL DEFAULT 0,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  error_code text,
  sanitized_error text,
  fallback_used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_diag_created ON public.ai_diagnostics_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_diag_corr ON public.ai_diagnostics_logs(correlation_id);

-- Upgrade ai_knowledge_documents if present cleanly
ALTER TABLE IF EXISTS public.ai_knowledge_documents
  ADD COLUMN IF NOT EXISTS indexing_status text NOT NULL DEFAULT 'indexed',
  ADD COLUMN IF NOT EXISTS content_hash text,
  ADD COLUMN IF NOT EXISTS chunk_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS embedding_model text,
  ADD COLUMN IF NOT EXISTS embedding_status text NOT NULL DEFAULT 'local_hybrid',
  ADD COLUMN IF NOT EXISTS indexing_error text;

ALTER TABLE IF EXISTS public.ai_conversations
  ADD COLUMN IF NOT EXISTS summary text;

ALTER TABLE public.ai_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_diagnostics_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ai_provider_configs' AND policyname = 'ai_provider_cfg_admin'
  ) THEN
    CREATE POLICY ai_provider_cfg_admin ON public.ai_provider_configs
      FOR ALL TO authenticated USING (public.is_management()) WITH CHECK (public.is_management());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ai_diagnostics_logs' AND policyname = 'ai_diag_logs_read'
  ) THEN
    CREATE POLICY ai_diag_logs_read ON public.ai_diagnostics_logs
      FOR SELECT TO authenticated USING (public.is_management() OR user_id = auth.uid());
  END IF;
END $$;
