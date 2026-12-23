import crypto from "crypto";
import { getIstBusinessDate } from "@/lib/timezone";
import type {
  Order,
  OrderItem,
  ShopifyFulfillmentStatus,
  ShopifyPaymentStatus,
  StorefrontProduct,
} from "@/lib/types";

export const REQUIRED_SHOPIFY_SCOPES = [
  "read_orders",
  "read_all_orders",
  "read_products",
  "read_customers",
  "read_assigned_fulfillment_orders",
  "write_assigned_fulfillment_orders",
  "read_merchant_managed_fulfillment_orders",
  "write_merchant_managed_fulfillment_orders",
];

export interface ShopifyConfig {
  shopDomain: string;
  adminToken: string;
  apiVersion: string;
  webhookSecret?: string;
}

export function normalizeShopifyDomain(raw?: string): string {
  if (!raw) return "";
  return raw.trim().replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
}

export function getShopifyServerConfig(overrides?: {
  shopDomain?: string;
  adminToken?: string;
  apiVersion?: string;
  webhookSecret?: string;
}): ShopifyConfig | null {
  const shopDomain = normalizeShopifyDomain(
    overrides?.shopDomain || process.env.SHOPIFY_STORE_DOMAIN
  );
  const adminToken = overrides?.adminToken || process.env.SHOPIFY_ADMIN_API_TOKEN;
  const apiVersion = overrides?.apiVersion || process.env.SHOPIFY_API_VERSION || "2026-01";
  const webhookSecret = overrides?.webhookSecret || process.env.SHOPIFY_WEBHOOK_SECRET;

  if (
    !shopDomain ||
    !adminToken ||
    shopDomain.includes("your-store") ||
    adminToken.includes("shpat_your")
  ) {
    return null;
  }

  return { shopDomain, adminToken, apiVersion, webhookSecret };
}

export interface ShopifyTokenExchangeResult {
  access_token: string;
  scope?: string;
  expires_in?: number;
  expires_at?: string | null;
  refresh_token?: string;
}

export async function exchangeShopifyClientCredentials(
  shopDomain: string,
  clientId: string,
  clientSecret: string
): Promise<ShopifyTokenExchangeResult> {
  const domain = normalizeShopifyDomain(shopDomain);
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    scope?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    const code = data.error || `HTTP ${res.status}`;
    const desc = data.error_description || "Token exchange failed";
    if (code === "shop_not_permitted") {
      throw new Error(
        "Shopify returned shop_not_permitted for Client Credentials (app and store belong to different organizations). Click 'Install via Shopify OAuth' instead."
      );
    }
    throw new Error(`Shopify auth failed (${code}): ${desc}`);
  }

  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 86400;
  return {
    access_token: data.access_token,
    scope: data.scope,
    expires_in: expiresIn,
    expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

export async function exchangeShopifyOAuthCode(
  shopDomain: string,
  clientId: string,
  clientSecret: string,
  code: string
): Promise<ShopifyTokenExchangeResult> {
  const domain = normalizeShopifyDomain(shopDomain);
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    scope?: string;
    expires_in?: number;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      `Shopify OAuth token exchange failed: ${data.error_description || data.error || res.status}`
    );
  }

  return {
    access_token: data.access_token,
    scope: data.scope,
    expires_in: data.expires_in,
    expires_at:
      typeof data.expires_in === "number"
        ? new Date(Date.now() + data.expires_in * 1000).toISOString()
        : null,
    refresh_token: data.refresh_token,
  };
}

export async function refreshShopifyOAuthToken(
  shopDomain: string,
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<ShopifyTokenExchangeResult> {
  const domain = normalizeShopifyDomain(shopDomain);
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    scope?: string;
    expires_in?: number;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      `Shopify OAuth refresh failed: ${data.error_description || data.error || res.status}`
    );
  }

  return {
    access_token: data.access_token,
    scope: data.scope,
    expires_in: data.expires_in,
    expires_at:
      typeof data.expires_in === "number"
        ? new Date(Date.now() + data.expires_in * 1000).toISOString()
        : null,
    refresh_token: data.refresh_token || refreshToken,
  };
}

export function verifyShopifyOAuthHmac(
  searchParams: URLSearchParams,
  clientSecret: string
): boolean {
  const hmac = searchParams.get("hmac");
  if (!hmac || !clientSecret) return false;
  const pairs: string[] = [];
  const keys = Array.from(new Set(Array.from(searchParams.keys())))
    .filter((k) => k !== "hmac" && k !== "signature")
    .sort();
  for (const key of keys) {
    const val = searchParams.get(key) || "";
    pairs.push(`${key}=${val}`);
  }
  const message = pairs.join("&");
  const digest = crypto.createHmac("sha256", clientSecret).update(message).digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(hmac, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyShopifyWebhookSignature(
  rawBody: string | Buffer,
  hmacHeader: string | null,
  secret: string
): boolean {
  if (!hmacHeader || !secret) return false;
  const digest = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("base64");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(hmacHeader, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const ORDERS_GRAPHQL_QUERY = `
  query FetchOrders($first: Int!, $after: String, $query: String) {
    orders(first: $first, after: $after, query: $query, sortKey: CREATED_AT, reverse: true) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        cursor
        node {
          id
          name
          createdAt
          updatedAt
          cancelledAt
          cancelReason
          currencyCode
          displayFinancialStatus
          displayFulfillmentStatus
          phone
          tags
          paymentGatewayNames
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalReceivedSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalOutstandingSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          customAttributes {
            key
            value
          }
          customer {
            firstName
            lastName
            email
            phone
            defaultAddress {
              phone
            }
          }
          shippingAddress {
            name
            address1
            address2
            city
            province
            zip
            country
            phone
          }
          billingAddress {
            phone
          }
          shippingLine {
            title
          }
          fulfillments(first: 10) {
            trackingInfo(first: 5) {
              number
              company
              url
            }
          }
          lineItems(first: 50) {
            edges {
              node {
                id
                title
                variantTitle
                sku
                quantity
                fulfillableQuantity
                originalUnitPriceSet {
                  shopMoney {
                    amount
                  }
                }
                image {
                  url
                }
              }
            }
          }
        }
      }
    }
  }
`;

export async function shopifyGraphql<T>(
  config: ShopifyConfig,
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T> {
  const endpoint = `https://${config.shopDomain}/admin/api/${config.apiVersion}/graphql.json`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": config.adminToken,
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
    });

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After") || "2");
      await new Promise((r) => setTimeout(r, Math.min(retryAfter * 1000, 10000)));
      continue;
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Shopify GraphQL HTTP ${res.status}: ${text}`);
    }

    const json = (await res.json()) as {
      data?: T;
      errors?: Array<{ message: string; extensions?: { code?: string } }>;
      extensions?: {
        cost?: {
          throttleStatus?: {
            currentlyAvailable?: number;
            restoreRate?: number;
          };
        };
      };
    };

    const throttle = json.extensions?.cost?.throttleStatus;
    if (throttle && typeof throttle.currentlyAvailable === "number" && throttle.currentlyAvailable < 120) {
      const waitMs = Math.ceil(((150 - throttle.currentlyAvailable) / (throttle.restoreRate || 50)) * 1000);
      await new Promise((r) => setTimeout(r, Math.min(Math.max(waitMs, 500), 5000)));
    }

    if (json.errors?.length) {
      const throttled = json.errors.some((e) => e.extensions?.code === "THROTTLED");
      if (throttled && attempt < 3) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 1500));
        continue;
      }
      throw new Error(`Shopify GraphQL Error: ${json.errors.map((e) => e.message).join("; ")}`);
    }

    if (!json.data) {
      throw new Error("Shopify GraphQL returned empty data payload");
    }

    return json.data;
  }

  throw new Error("Shopify GraphQL request failed after rate-limit retries");
}

export async function testShopifyConnection(config: ShopifyConfig) {
  const data = await shopifyGraphql<{
    shop: {
      name: string;
      primaryDomain: { host: string };
      currencyCode: string;
      ianaTimezone: string;
    };
  }>(
    config,
    `query { shop { name primaryDomain { host } currencyCode ianaTimezone } }`
  );
  return data.shop;
}

export function mapShopifyPaymentStatus(raw?: string | null): ShopifyPaymentStatus {
  const val = (raw || "PENDING").toLowerCase();
  const allowed: ShopifyPaymentStatus[] = [
    "pending",
    "authorized",
    "paid",
    "partially_paid",
    "refunded",
    "partially_refunded",
    "voided",
    "expired",
  ];
  return allowed.includes(val as ShopifyPaymentStatus)
    ? (val as ShopifyPaymentStatus)
    : "pending";
}

export function mapShopifyFulfillmentStatus(raw?: string | null): ShopifyFulfillmentStatus {
  const val = (raw || "UNFULFILLED").toLowerCase();
  if (val === "partially_fulfilled" || val === "partial") return "partial";
  const allowed: ShopifyFulfillmentStatus[] = [
    "unfulfilled",
    "partial",
    "fulfilled",
    "restocked",
    "on_hold",
    "scheduled",
  ];
  return allowed.includes(val as ShopifyFulfillmentStatus)
    ? (val as ShopifyFulfillmentStatus)
    : "unfulfilled";
}

interface ShopifyOrderNode {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  currencyCode: string;
  displayFinancialStatus: string;
  displayFulfillmentStatus: string;
  phone?: string | null;
  tags?: string[];
  paymentGatewayNames?: string[];
  totalPriceSet?: { shopMoney?: { amount?: string; currencyCode?: string } };
  totalReceivedSet?: { shopMoney?: { amount?: string; currencyCode?: string } };
  totalOutstandingSet?: { shopMoney?: { amount?: string; currencyCode?: string } };
  customAttributes?: Array<{ key: string; value?: string | null }>;
  customer?: {
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
    defaultAddress?: { phone?: string | null } | null;
  } | null;
  shippingAddress?: {
    name?: string | null;
    address1?: string | null;
    address2?: string | null;
    city?: string | null;
    province?: string | null;
    zip?: string | null;
    country?: string | null;
    phone?: string | null;
  } | null;
  billingAddress?: {
    phone?: string | null;
  } | null;
  shippingLine?: { title?: string | null } | null;
  fulfillments?: Array<{
    trackingInfo?: Array<{ number?: string | null; company?: string | null; url?: string | null }>;
  }>;
  lineItems?: {
    edges: Array<{
      node: {
        id: string;
        title: string;
        variantTitle?: string | null;
        sku?: string | null;
        quantity: number;
        fulfillableQuantity?: number;
        originalUnitPriceSet?: { shopMoney?: { amount?: string } };
        image?: { url?: string | null } | null;
      };
    }>;
  };
}

export function normalizeShopifyGraphqlOrder(
  node: ShopifyOrderNode,
  storeId: string | null
): Omit<Order, "id" | "created_at" | "updated_at" | "version" | "internal_status" | "priority" | "assigned_staff_id" | "assigned_at" | "last_status_updated_at" | "completed_at" | "hold_reason_code" | "hold_reason_notes" | "carried_forward_count" | "dispatch_confirmed_by" | "dispatch_confirmed_at"> {
  const createdIso = node.createdAt;
  const dueDate = new Date(new Date(createdIso).getTime() + 24 * 60 * 60 * 1000).toISOString();
  const tracking = node.fulfillments?.[0]?.trackingInfo?.[0];
  const customerName =
    node.shippingAddress?.name?.trim() ||
    [node.customer?.firstName, node.customer?.lastName].filter(Boolean).join(" ").trim() ||
    "Walk-in / Guest Customer";
  const resolvedPhone =
    node.shippingAddress?.phone ||
    node.phone ||
    node.billingAddress?.phone ||
    node.customer?.defaultAddress?.phone ||
    node.customer?.phone ||
    null;

  const attrs = node.customAttributes || [];
  const attrVal = (key: string) =>
    attrs.find((a) => a.key.toLowerCase() === key.toLowerCase())?.value || null;
  const totalAmt = Number(node.totalPriceSet?.shopMoney?.amount || 0);
  const receivedAmt = node.totalReceivedSet?.shopMoney?.amount != null
    ? Number(node.totalReceivedSet.shopMoney.amount)
    : undefined;
  const outstandingAmt = node.totalOutstandingSet?.shopMoney?.amount != null
    ? Number(node.totalOutstandingSet.shopMoney.amount)
    : undefined;

  const items: OrderItem[] = (node.lineItems?.edges || []).map(({ node: li }) => ({
    id: crypto.randomUUID(),
    order_id: "",
    shopify_line_item_id: li.id,
    product_title: li.title,
    variant_title: li.variantTitle || null,
    sku: li.sku || null,
    quantity: li.quantity,
    fulfilled_quantity: Math.max(0, li.quantity - (li.fulfillableQuantity ?? li.quantity)),
    unit_price: Number(li.originalUnitPriceSet?.shopMoney?.amount || 0),
    image_url: li.image?.url || null,
  }));

  return {
    shopify_store_id: storeId,
    shopify_order_id: node.id,
    shopify_order_number: node.name,
    shopify_created_at: createdIso,
    business_date: getIstBusinessDate(createdIso),
    customer_name: customerName,
    customer_email: node.customer?.email || null,
    customer_phone: resolvedPhone,
    shipping_address: {
      address1: node.shippingAddress?.address1 || undefined,
      address2: node.shippingAddress?.address2 || undefined,
      city: node.shippingAddress?.city || undefined,
      province: node.shippingAddress?.province || undefined,
      zip: node.shippingAddress?.zip || undefined,
      country: node.shippingAddress?.country || undefined,
    },
    shipping_method: node.shippingLine?.title || null,
    tracking_number: tracking?.number || null,
    tracking_company: tracking?.company || null,
    tracking_url: tracking?.url || null,
    currency: node.totalPriceSet?.shopMoney?.currencyCode || node.currencyCode || "INR",
    total_amount: totalAmt,
    ...(receivedAmt !== undefined ? { paid_amount: receivedAmt } : {}),
    ...(outstandingAmt !== undefined ? { outstanding_amount: outstandingAmt } : {}),
    ...(node.paymentGatewayNames ? { payment_gateway_names: node.paymentGatewayNames } : {}),
    ...(node.tags ? { tags: node.tags } : {}),
    ...(attrVal("Breeze Order Id") ? { breeze_order_id: attrVal("Breeze Order Id") } : {}),
    ...(attrVal("PG Transaction Id") ? { pg_transaction_id: attrVal("PG Transaction Id") } : {}),
    ...(attrVal("Partial Payment Method") ? { partial_payment_method: attrVal("Partial Payment Method") } : {}),
    shopify_payment_status: mapShopifyPaymentStatus(node.displayFinancialStatus),
    shopify_fulfillment_status: mapShopifyFulfillmentStatus(node.displayFulfillmentStatus),
    is_cancelled: Boolean(node.cancelledAt),
    cancelled_at: node.cancelledAt,
    cancel_reason: node.cancelReason,
    due_at: dueDate,
    items,
  };
}

export async function fetchShopifyOrdersPage(
  config: ShopifyConfig,
  options: { after?: string | null; updatedSinceIso?: string | null; first?: number }
) {
  const queryFilter = options.updatedSinceIso
    ? `status:any updated_at:>='${options.updatedSinceIso}'`
    : "status:any";

  const data = await shopifyGraphql<{
    orders: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{ cursor: string; node: ShopifyOrderNode }>;
    };
  }>(config, ORDERS_GRAPHQL_QUERY, {
    first: options.first ?? 50,
    after: options.after ?? null,
    query: queryFilter,
  });

  return data.orders;
}

/**
 * Explicit Shopify Fulfillment creation. Only invoked when a Team Lead explicitly
 * confirms physical dispatch and triggers fulfillment. Never called automatically
 * on internal order completion.
 */
export async function createExplicitShopifyFulfillment(
  config: ShopifyConfig,
  params: {
    shopifyOrderId: string;
    trackingNumber: string;
    trackingCompany: string;
    trackingUrl?: string;
    notifyCustomer: boolean;
  }
) {
  const foData = await shopifyGraphql<{
    order: {
      fulfillmentOrders: {
        edges: Array<{ node: { id: string; status: string } }>;
      };
    } | null;
  }>(
    config,
    `query FulfillmentOrders($id: ID!) {
      order(id: $id) {
        fulfillmentOrders(first: 10) {
          edges { node { id status } }
        }
      }
    }`,
    { id: params.shopifyOrderId }
  );

  const openFo = foData.order?.fulfillmentOrders.edges
    .map((e) => e.node)
    .filter((fo) => fo.status === "OPEN" || fo.status === "IN_PROGRESS");

  if (!openFo || openFo.length === 0) {
    throw new Error("No open Shopify fulfillment orders found for this order");
  }

  const mutationData = await shopifyGraphql<{
    fulfillmentCreate: {
      fulfillment: { id: string; status: string } | null;
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(
    config,
    `mutation FulfillmentCreate($fulfillment: FulfillmentInput!) {
      fulfillmentCreate(fulfillment: $fulfillment) {
        fulfillment { id status }
        userErrors { field message }
      }
    }`,
    {
      fulfillment: {
        lineItemsByFulfillmentOrder: openFo.map((fo) => ({ fulfillmentOrderId: fo.id })),
        notifyCustomer: params.notifyCustomer,
        trackingInfo: {
          number: params.trackingNumber,
          company: params.trackingCompany,
          url: params.trackingUrl || undefined,
        },
      },
    }
  );

  if (mutationData.fulfillmentCreate.userErrors.length > 0) {
    throw new Error(
      mutationData.fulfillmentCreate.userErrors.map((e) => e.message).join("; ")
    );
  }

  return mutationData.fulfillmentCreate.fulfillment;
}

const PRODUCTS_GRAPHQL_QUERY = `
  query FetchCatalogProducts($first: Int!, $query: String) {
    products(first: $first, query: $query, sortKey: UPDATED_AT, reverse: true) {
      edges {
        node {
          id
          handle
          title
          description
          productType
          tags
          status
          featuredImage {
            url
          }
          priceRangeV2 {
            minVariantPrice {
              amount
              currencyCode
            }
          }
          variants(first: 15) {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
                availableForSale
                inventoryQuantity
              }
            }
          }
        }
      }
    }
  }
`;

export async function fetchShopifyCatalogProducts(
  config: ShopifyConfig,
  first = 40
): Promise<StorefrontProduct[]> {
  const data = await shopifyGraphql<{
    products: {
      edges: Array<{
        node: {
          id: string;
          handle: string;
          title: string;
          description: string | null;
          productType: string | null;
          tags: string[];
          status: string;
          featuredImage?: { url: string } | null;
          priceRangeV2?: {
            minVariantPrice?: { amount?: string; currencyCode?: string };
          };
          variants: {
            edges: Array<{
              node: {
                id: string;
                title: string;
                sku: string | null;
                price: string;
                compareAtPrice: string | null;
                availableForSale: boolean;
                inventoryQuantity: number | null;
              };
            }>;
          };
        };
      }>;
    };
  }>(config, PRODUCTS_GRAPHQL_QUERY, { first, query: "status:active" });

  return data.products.edges.map(({ node }) => {
    const variants = node.variants.edges.map((e) => ({
      id: e.node.id,
      title: e.node.title || "Default",
      sku: e.node.sku || null,
      price: Number(e.node.price || 0),
      compare_at_price: e.node.compareAtPrice ? Number(e.node.compareAtPrice) : null,
      available_for_sale: Boolean(e.node.availableForSale),
      inventory_quantity: e.node.inventoryQuantity ?? null,
    }));

    return {
      id: node.id,
      handle: node.handle,
      title: node.title,
      description: node.description || "",
      product_type: node.productType || "Signature Collection",
      tags: node.tags || [],
      image_url: node.featuredImage?.url || null,
      currency: node.priceRangeV2?.minVariantPrice?.currencyCode || "INR",
      price_min: Number(node.priceRangeV2?.minVariantPrice?.amount || variants[0]?.price || 0),
      available_for_sale: variants.some((v) => v.available_for_sale),
      variants,
      source: "shopify" as const,
    };
  });
}

export async function createShopifyDraftCheckout(
  config: ShopifyConfig,
  params: {
    customerName: string;
    email?: string;
    phone: string;
    shippingAddress: {
      address1: string;
      city: string;
      province?: string;
      zip: string;
    };
    note?: string;
    lineItems: Array<{
      variantId?: string;
      title: string;
      price: number;
      quantity: number;
    }>;
  }
) {
  const [firstName, ...rest] = params.customerName.trim().split(/\s+/);
  const lastName = rest.join(" ") || undefined;

  const lineItemsInput = params.lineItems.map((item) =>
    item.variantId && item.variantId.startsWith("gid://shopify/ProductVariant/")
      ? { variantId: item.variantId, quantity: item.quantity }
      : {
          title: item.title,
          originalUnitPrice: item.price.toFixed(2),
          quantity: item.quantity,
        }
  );

  const res = await shopifyGraphql<{
    draftOrderCreate: {
      draftOrder: { id: string; name: string; invoiceUrl: string | null } | null;
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(
    config,
    `mutation DraftOrderCreate($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) {
        draftOrder {
          id
          name
          invoiceUrl
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      input: {
        email: params.email || undefined,
        phone: params.phone,
        note: params.note || "Created via KC Customer App",
        shippingAddress: {
          firstName,
          lastName,
          address1: params.shippingAddress.address1,
          city: params.shippingAddress.city,
          province: params.shippingAddress.province || undefined,
          zip: params.shippingAddress.zip,
          countryCode: "IN",
          phone: params.phone,
        },
        lineItems: lineItemsInput,
      },
    }
  );

  if (res.draftOrderCreate.userErrors.length > 0) {
    throw new Error(
      res.draftOrderCreate.userErrors.map((e) => e.message).join("; ")
    );
  }

  return res.draftOrderCreate.draftOrder;
}
