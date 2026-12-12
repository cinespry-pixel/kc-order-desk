-- =============================================================================
-- KC ORDER DESK — 0004 Cron Scheduling (Asia/Kolkata aligned via pg_cron + pg_net)
-- =============================================================================

-- Enable extensions when running on Supabase PostgreSQL
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- NOTE: Configure Supabase Vault secrets before enabling pg_net calls:
--   SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   SELECT vault.create_secret('<cron_or_service_token>', 'cron_secret');

-- Master 5-minute operational tick:
-- Evaluates Asia/Kolkata schedules (09:00, 09:05, 11:30, 14:00, 16:30, 18:30),
-- carries forward unfinished orders, triggers auto-allocation, runs escalation checks,
-- and processes notification retry queue.
SELECT cron.schedule(
  'kc-order-desk-operational-tick',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/scheduled-dispatcher',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    ),
    body := jsonb_build_object('source', 'pg_cron', 'triggered_at', now())
  );
  $$
);

-- Incremental Shopify sync every 15 minutes (fallback recovery alongside webhooks)
SELECT cron.schedule(
  'kc-order-desk-shopify-incremental-sync',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/shopify-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    ),
    body := jsonb_build_object('sync_type', 'incremental', 'source', 'pg_cron')
  );
  $$
);
