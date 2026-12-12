# Cron Scheduling & Vercel Deployment

## Automated IST Schedule (`Asia/Kolkata`)
All operational schedules run server-side via Supabase `pg_cron` calling the `scheduled-dispatcher` Edge Function every 5 minutes (`*/5 * * * *`). Because `scheduled-dispatcher` evaluates `AT TIME ZONE 'Asia/Kolkata'` against the `notification_schedules` table and `working_calendar` holidays, Team Leads can edit schedule times or pause rules directly in **Automation Settings** without redeploying SQL cron jobs.

Default IST schedule:
- **09:00 IST** — Morning Management Report (MD & Team Lead)
- **09:05 IST** — Auto-Allocation & Individual Staff Allocation Reports (Staff 1–3)
- **11:30 IST** — Pending Order Reminder (Staff 1–3)
- **14:00 IST** — Midday Performance Report (MD & Team Lead)
- **16:30 IST** — Remaining Order Reminder (Staff 1–3)
- **18:30 IST** — Final Daily Closing Report (MD & Team Lead)
- **Every 15 min** — Incremental Shopify sync recovery (`shopify-sync`) + WhatsApp retry queue (`whatsapp-dispatch`) + Smart Escalation checks (`24h / 48h / 72h / stale / target`).

---

## Vercel Deployment
1. Import the repository into Vercel and set Framework Preset to **Next.js**.
2. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
3. Ensure `KC_DEV_FIXTURE_MODE` is **`false`** (or unset) in Production.
4. Set `NEXT_PUBLIC_APP_URL` to your canonical HTTPS domain (e.g. `https://desk.kchinnadurai.in`).
5. Deploy and verify `/api/health` returns `"supabase_configured": true` and `"dev_fixture_mode": false`.
