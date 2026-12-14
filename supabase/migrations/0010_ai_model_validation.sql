-- =============================================================================
-- KC LIVE AI 2.0 — 0010 Model Capability Verification & Unavailable Tracking
-- Additive migration preserving all existing data and configurations.
-- =============================================================================

ALTER TABLE IF EXISTS public.ai_provider_configs
  ADD COLUMN IF NOT EXISTS unavailable_models jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS verified_models jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS capabilities_summary jsonb NOT NULL DEFAULT '{}'::jsonb;
