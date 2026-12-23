# KC Order & Dispatch — Production Setup Guide

## 1. Shopify Embedded App & Scopes
Required scopes (already configured in `shopify.app.toml`):
- `read_orders`, `write_orders`, `read_all_orders`
- `read_customers`, `write_customers`
- `read_products`, `read_locations`
- `read_assigned_fulfillment_orders`, `write_assigned_fulfillment_orders`
- `read_merchant_managed_fulfillment_orders`, `write_merchant_managed_fulfillment_orders`
- `read_third_party_fulfillment_orders`, `write_third_party_fulfillment_orders`
- `read_fulfillments`, `write_fulfillments`

To connect **KC Order Desk**:
- **Dev App (Auto 24h)** — paste **Client ID** + **Client Secret (`shpss_...`)** (recommended for same-org apps)
- **Dev App (OAuth)** — 1-click browser login & permanent token
- **Direct Token** — paste an **Admin API Access Token (`shpat_...`)** (NOT `shpss_...`)

To deploy the Shopify Admin Order Details extension:
1. Run `shopify app deploy` from the project root.
2. Link the KC Dispatch action to `https://<your-domain>/embedded/order?order_id=<ORDER_ID>`.

## 2. India Post API (Sandbox vs Production)
- **Sandbox (UAT):** `https://test.cept.gov.in/beextcustomer` (Customer ID `9999706800`)
- **Production:** `https://app.indiapost.gov.in/beextcustomer` (Customer ID `3000070180`, Contract `40153207`, Tambaram BPC PIN `600045`)
- Complete the **Go Live** approval on `https://app.indiapost.gov.in/developer-portal/production` and allowlist your production server IPv4 under **IP Allowlist** before enabling live bookings.

## 3. Database Migration
Run `supabase/migrations/0012_kc_ops_upgrade.sql` in Supabase PostgreSQL to provision:
- `ops_staff_accounts` (Iswarya, Nithiya, Sasi, Kumutha + Team Lead / Admin)
- `ops_order_state` (17-stage workflow, packing checklist, multiple barcodes)
- `ops_order_locks` (15-min auto-expiring locks)
- `ops_shipment_idempotency` (duplicate booking prevention)
- `ops_failed_shopify_retries` (retry Shopify fulfillment without re-booking)
- `ops_activity_logs` (immutable append-only audit log with trigger protection)

## 4. Safety Guarantees
- Client-supplied staff names are never trusted; identity is always derived from the verified session.
- Duplicate India Post bookings are blocked via server-side idempotency keys.
- If Shopify fulfillment fails after India Post booking succeeds, the order is queued in `ops_failed_shopify_retries` so staff retry **only Shopify** without creating a second parcel.
