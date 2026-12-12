-- =============================================================================
-- KC ORDER DESK — 0005 Extend app_role Enum (Separate Tx for PostgreSQL Enum Commit)
-- =============================================================================

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'ecommerce_manager';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'creative_staff';
