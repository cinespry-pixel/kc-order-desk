# Shopify & Meta WhatsApp Cloud API Setup

## Shopify Admin GraphQL API
1. In Shopify Admin, open **Settings → Apps and sales channels → Develop apps → Create an app** (`KC Order Desk`).
2. Assign minimum required Admin API scopes:
   - `read_orders`
   - `read_assigned_fulfillment_orders`, `write_assigned_fulfillment_orders` (only for explicit dispatch fulfillment)
   - `read_merchant_managed_fulfillment_orders`, `write_merchant_managed_fulfillment_orders`
   - `read_customers`, `read_products`
3. Install the app and copy the **Admin API access token** (`shpat_...`) into `SHOPIFY_ADMIN_API_TOKEN` (never `NEXT_PUBLIC_`).
4. Configure Shopify Webhooks pointing to `https://your-domain.com/api/integrations/shopify/webhook` (or the Supabase Edge Function `/functions/v1/shopify-webhook`):
   - `orders/create`
   - `orders/updated`
   - `orders/cancelled`
   - `orders/fulfilled`
   - `orders/partially_fulfilled`
   Copy the webhook signing secret into `SHOPIFY_WEBHOOK_SECRET`.

---

## Meta WhatsApp Cloud API
1. Create a Meta Business App in Meta for Developers and add the **WhatsApp** product.
2. Create a permanent **System User** in Business Settings with `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
3. Record:
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_BUSINESS_ACCOUNT_ID`
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_APP_SECRET` (for `X-Hub-Signature-256` verification)
4. Submit and approve the 6 utility templates in Meta WhatsApp Manager:
   - `kc_morning_management_v1`
   - `kc_staff_allocation_v1`
   - `kc_staff_reminder_v1`
   - `kc_midday_performance_v1`
   - `kc_daily_closing_v1`
   - `kc_escalation_alert_v1`
5. Configure Meta Webhook callback URL:
   `https://your-domain.com/api/integrations/whatsapp/webhook` (Verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`).
6. Test end-to-end with `WHATSAPP_DRY_RUN="true"` before switching to `"false"` in production.
