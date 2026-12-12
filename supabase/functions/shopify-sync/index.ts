// Supabase Edge Function: shopify-sync
// Synchronizes orders from Shopify GraphQL Admin API with cursor pagination & rate-limit backoff.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ORDERS_QUERY = `
  query FetchOrders($first: Int!, $after: String, $query: String) {
    orders(first: $first, after: $after, query: $query, sortKey: CREATED_AT, reverse: false) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id name createdAt updatedAt cancelledAt cancelReason currencyCode
          displayFinancialStatus displayFulfillmentStatus
          totalPriceSet { shopMoney { amount currencyCode } }
          customer { firstName lastName email phone }
          shippingAddress { address1 address2 city province zip country }
          shippingLine { title }
          lineItems(first: 50) {
            edges {
              node {
                id title variantTitle sku quantity fulfillableQuantity
                originalUnitPriceSet { shopMoney { amount } }
                image { url }
              }
            }
          }
        }
      }
    }
  }
`;

function toIstBusinessDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret && req.headers.get("x-cron-secret") !== cronSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const shopDomain = Deno.env.get("SHOPIFY_STORE_DOMAIN");
  const adminToken = Deno.env.get("SHOPIFY_ADMIN_API_TOKEN");
  const apiVersion = Deno.env.get("SHOPIFY_API_VERSION") ?? "2025-01";

  const supabase = createClient(supabaseUrl, serviceKey);
  const body = await req.json().catch(() => ({}));
  const syncType = body.sync_type ?? "incremental";

  if (!shopDomain || !adminToken) {
    await supabase.from("sync_logs").insert({
      sync_type: syncType,
      status: "failed",
      error_details: { message: "Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_API_TOKEN" },
      finished_at: new Date().toISOString(),
    });
    return new Response(JSON.stringify({ ok: false, reason: "Shopify credentials missing" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { data: store } = await supabase
    .from("shopify_stores")
    .select("*")
    .eq("is_primary", true)
    .maybeSingle();

  let after: string | null = syncType === "initial" ? null : store?.last_order_cursor ?? null;
  let hasNext = true;
  let fetched = 0;
  let upserted = 0;

  while (hasNext) {
    const queryFilter =
      syncType === "incremental" && store?.last_sync_at
        ? `status:any updated_at:>='${store.last_sync_at}'`
        : "status:any";

    const resp = await fetch(
      `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": adminToken,
        },
        body: JSON.stringify({
          query: ORDERS_QUERY,
          variables: { first: 50, after, query: queryFilter },
        }),
      }
    );

    if (resp.status === 429) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }

    const json = await resp.json();
    const edges = json?.data?.orders?.edges ?? [];
    for (const edge of edges) {
      fetched++;
      const n = edge.node;
      const customerName =
        [n.customer?.firstName, n.customer?.lastName].filter(Boolean).join(" ") || "Guest";
      const { data: orderRow } = await supabase
        .from("orders")
        .upsert(
          {
            shopify_store_id: store?.id ?? null,
            shopify_order_id: n.id,
            shopify_order_number: n.name,
            shopify_created_at: n.createdAt,
            business_date: toIstBusinessDate(n.createdAt),
            customer_name: customerName,
            customer_email: n.customer?.email ?? null,
            customer_phone: n.customer?.phone ?? null,
            shipping_address: n.shippingAddress ?? {},
            shipping_method: n.shippingLine?.title ?? null,
            currency: n.totalPriceSet?.shopMoney?.currencyCode ?? n.currencyCode ?? "INR",
            total_amount: Number(n.totalPriceSet?.shopMoney?.amount ?? 0),
            shopify_payment_status: (n.displayFinancialStatus ?? "PENDING").toLowerCase(),
            shopify_fulfillment_status:
              n.displayFulfillmentStatus === "PARTIALLY_FULFILLED"
                ? "partial"
                : (n.displayFulfillmentStatus ?? "UNFULFILLED").toLowerCase(),
            is_cancelled: Boolean(n.cancelledAt),
            cancelled_at: n.cancelledAt,
            cancel_reason: n.cancelReason,
            due_at: new Date(new Date(n.createdAt).getTime() + 86400000).toISOString(),
          },
          { onConflict: "shopify_order_id" }
        )
        .select("id")
        .single();

      if (orderRow?.id && n.lineItems?.edges?.length) {
        await supabase.from("order_items").upsert(
          n.lineItems.edges.map(({ node: li }: { node: Record<string, unknown> }) => ({
            order_id: orderRow.id,
            shopify_line_item_id: li.id,
            product_title: li.title,
            variant_title: li.variantTitle ?? null,
            sku: li.sku ?? null,
            quantity: li.quantity,
            fulfilled_quantity: Math.max(
              0,
              Number(li.quantity) - Number(li.fulfillableQuantity ?? li.quantity)
            ),
            unit_price: Number(
              (li.originalUnitPriceSet as { shopMoney?: { amount?: string } })?.shopMoney?.amount ?? 0
            ),
            image_url: (li.image as { url?: string } | null)?.url ?? null,
          })),
          { onConflict: "order_id,shopify_line_item_id" }
        );
      }
      upserted++;
    }

    after = json?.data?.orders?.pageInfo?.endCursor ?? null;
    hasNext = Boolean(json?.data?.orders?.pageInfo?.hasNextPage);
  }

  await supabase.from("sync_logs").insert({
    store_id: store?.id ?? null,
    sync_type: syncType,
    status: "completed",
    orders_fetched: fetched,
    orders_upserted: upserted,
    cursor_after: after,
    finished_at: new Date().toISOString(),
  });

  if (store?.id) {
    await supabase
      .from("shopify_stores")
      .update({
        is_connected: true,
        last_sync_at: new Date().toISOString(),
        last_order_cursor: after,
        last_health_status: "healthy",
      })
      .eq("id", store.id);
  }

  return new Response(JSON.stringify({ ok: true, fetched, upserted }), {
    headers: { "Content-Type": "application/json" },
  });
});
