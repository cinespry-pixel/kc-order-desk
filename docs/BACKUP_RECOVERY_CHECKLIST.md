# Database Backup, Recovery & Production Verification Checklist

## Backup & Recovery Guide
1. **Daily Automated Backups**: Enable Supabase Point-in-Time Recovery (PITR) or daily logical backups on the production project.
2. **Manual Logical Snapshot**:
   ```bash
   pg_dump "$SUPABASE_DB_URL" --schema=public --format=custom --file="kc_order_desk_$(date +%F).dump"
   ```
3. **Recovery Drill**:
   ```bash
   pg_restore --clean --if-exists --dbname="$STAGING_DB_URL" kc_order_desk_YYYY-MM-DD.dump
   ```
4. **Webhook Recovery**: After restoring from a snapshot, run **Shopify Integration → Webhook Recovery / Incremental Sync** to backfill any missed Shopify orders between backup timestamp and restore time.

---

## Production Verification Checklist
- [ ] `KC_DEV_FIXTURE_MODE` is `false` or unset in production environment.
- [ ] Public Supabase signup is disabled (`enable_signup = false`).
- [ ] All 4 SQL migrations (`0001`–`0004`) and `seed.sql` applied cleanly.
- [ ] RLS verified: Staff cannot read unassigned orders or other staff members' orders.
- [ ] Managing Director verified read-only on order mutations and integration edits.
- [ ] Shopify GraphQL connection test succeeds; webhook HMAC secret verified.
- [ ] WhatsApp dry-run test succeeds for all 5 recipients before setting `WHATSAPP_DRY_RUN="false"`.
- [ ] `pg_cron` jobs (`kc-order-desk-operational-tick`, `kc-order-desk-shopify-incremental-sync`) active in `cron.job`.
- [ ] `/api/health` returns `200 OK` with `Asia/Kolkata` timezone.
