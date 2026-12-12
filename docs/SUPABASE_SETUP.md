# Supabase Configuration Guide

## 1. Create Project & Disable Public Signup
1. Create a new Supabase project in the `ap-south-1` (Mumbai) region for lowest latency to India (`Asia/Kolkata`).
2. In **Authentication → Providers → Email**, disable **Allow new users to sign up** (`enable_signup = false`).
3. Add `https://your-domain.com/auth/reset-password` to **Authentication → URL Configuration → Redirect URLs**.

## 2. Apply Version-Controlled Migrations
Run migrations in order using the Supabase CLI:
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```
Files applied from `supabase/migrations/`:
- `0001_initial_schema.sql` — 22 core tables, constraints, and indexes.
- `0002_functions_and_triggers.sql` — `ist_business_date`, `allocate_orders_transactional` (`FOR UPDATE SKIP LOCKED`), `carry_forward_unfinished_orders`, and `update_order_status_tx`.
- `0003_rls_policies.sql` — Strict Row Level Security enforcing MD read-only, Team Lead full authority, and Staff assigned-only visibility.
- `0004_cron_setup.sql` — `pg_cron` + `pg_net` jobs.

Then apply reference seed data (`supabase/seed.sql`).

## 3. Provision Initial 5 Internal Accounts
Use the Supabase Dashboard (**Authentication → Users → Add User**) or Admin API to create the 5 initial accounts (1 Managing Director, 1 Team Lead, 3 Ecommerce Staff), then insert matching rows into `public.profiles` and `public.staff_members` (for the 3 staff users) and `public.notification_recipients`.

## 4. Deploy Edge Functions & Vault Secrets
Set secrets and deploy all 5 functions:
```bash
supabase secrets set \
  SHOPIFY_STORE_DOMAIN="your-store.myshopify.com" \
  SHOPIFY_ADMIN_API_TOKEN="shpat_..." \
  SHOPIFY_API_VERSION="2025-01" \
  SHOPIFY_WEBHOOK_SECRET="..." \
  WHATSAPP_PHONE_NUMBER_ID="..." \
  WHATSAPP_ACCESS_TOKEN="..." \
  WHATSAPP_VERIFY_TOKEN="..." \
  WHATSAPP_APP_SECRET="..." \
  WHATSAPP_DRY_RUN="false" \
  CRON_SECRET="<32-byte-hex>"

supabase functions deploy shopify-sync
supabase functions deploy shopify-webhook --no-verify-jwt
supabase functions deploy whatsapp-dispatch
supabase functions deploy whatsapp-webhook --no-verify-jwt
supabase functions deploy scheduled-dispatcher
```

Register Vault secrets for `pg_cron`:
```sql
SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
SELECT vault.create_secret('<CRON_SECRET>', 'cron_secret');
```
