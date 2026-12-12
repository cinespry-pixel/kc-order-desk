# KC Order Desk — K. Chinnadurai & Co.

Production-ready internal ecommerce operations ledger, staff order allocation engine, Shopify GraphQL synchronization platform, and Meta WhatsApp Cloud API reporting system for **K. Chinnadurai & Co.**

---

## Architecture & Capabilities

- **Framework**: Next.js App Router (TypeScript) + Tailwind CSS + Radix UI primitives + Recharts + Lucide Icons + Zod validation + ExcelJS.
- **Database & Auth**: Supabase PostgreSQL with 22 version-controlled tables, transactional PL/pgSQL functions (`FOR UPDATE SKIP LOCKED`), strict Row Level Security (RLS), Supabase Auth (public signup disabled), Realtime subscriptions, Edge Functions, and `pg_cron` + `pg_net`.
- **Shopify Integration**: Server-only GraphQL Admin API (`2025-01`) with cursor pagination, throttle/cost handling, HMAC-SHA256 webhook verification, idempotent upserts, and explicit dispatch-confirmed fulfillment (internal completion never auto-fulfills Shopify).
- **WhatsApp Cloud API**: Server-only Meta Graph API (`v21.0`), approved template mapping, opt-in management, `X-Hub-Signature-256` delivery webhooks, persistent retry queue with exponential backoff, and dry-run testing mode.
- **Timezones**: UTC stored timestamps across PostgreSQL; `Asia/Kolkata` (IST) operational business dates, working hours, holidays, and 6 daily scheduled reports (`09:00`, `09:05`, `11:30`, `14:00`, `16:30`, `18:30` IST).

---

## Application Pages (16 Modules)

1. `/` — Overview Dashboard (real-time KPIs, trends, aging, staff matrix, priority orders, integration health)
2. `/orders` — All Orders (Table, Kanban, Cards views, bulk actions, order detail drawer)
3. `/orders/unfulfilled` — Unfulfilled & Partially Fulfilled Queue
4. `/orders/payment-pending` — Payment Pending Queue
5. `/orders/overdue` — Overdue SLA Queue
6. `/orders/on-hold` — On Hold Orders (mandatory hold reasons)
7. `/workspace` — My Workspace (individual staff workbench & quick progression)
8. `/team` — Team Management (account provisioning, targets, availability, activation)
9. `/reports` — Reports & Analytics (daily/weekly/monthly/custom filters, CSV & `.xlsx` exports)
10. `/notifications` — Notification Center (queue, retries, escalations, manual dispatch)
11. `/activity` — Activity Logs (audit trail, sync logs, webhook events, escalation history)
12. `/integrations/shopify` — Shopify Integration & Sync Controls
13. `/integrations/whatsapp` — WhatsApp Integration, Templates & Recipients
14. `/settings/automation` — Auto-Allocation, IST Schedules & Escalation Rules
15. `/settings` — General Settings, Theme & Scheduled Job Monitor
16. `/profile` — User Profile & Role Permissions

---

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment configuration:
   ```bash
   cp .env.example .env.local
   ```
3. Run against **Supabase** (recommended for staging/production) or enable **Isolated Dev Fixtures** (`KC_DEV_FIXTURE_MODE=true` in `.env.local` when external credentials are not yet connected).
4. Start development server:
   ```bash
   npm run dev
   ```
5. Run verification suite:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run test:e2e
   npm run build
   ```

---

## Documentation Index

- [Supabase Setup & Migrations](docs/SUPABASE_SETUP.md)
- [Shopify & WhatsApp Cloud API Setup](docs/SHOPIFY_WHATSAPP_SETUP.md)
- [Cron Scheduling & Vercel Deployment](docs/CRON_AND_DEPLOYMENT.md)
- [Database Backup, Recovery & Production Checklist](docs/BACKUP_RECOVERY_CHECKLIST.md)
