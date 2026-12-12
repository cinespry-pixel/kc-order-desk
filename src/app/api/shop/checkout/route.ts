import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-helpers";
import {
  createCustomerOrder,
  getPublicStorefrontData,
  isDevFixtureMode,
} from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";
import { customerCheckoutSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "shop-client";
  const rl = checkRateLimit(`shop_checkout:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return jsonError("Too many checkout attempts. Please wait a minute.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = customerCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid checkout details", 400);
  }

  const isDev = isDevFixtureMode();
  try {
    const { config, products } = await getPublicStorefrontData(isDev, false);
    if (config.maintenance_mode) {
      return jsonError(config.maintenance_message || "Storefront temporarily paused", 503);
    }
    if (parsed.data.payment_method === "cod" && !config.allow_cod_orders) {
      return jsonError("Cash on Delivery is currently disabled by Admin", 400);
    }
    if (
      parsed.data.payment_method === "whatsapp_confirm" &&
      !config.allow_whatsapp_checkout
    ) {
      return jsonError("WhatsApp Checkout is currently disabled by Admin", 400);
    }

    // Reconcile server prices when catalog matches variant ID to prevent tampering
    const verifiedItems = parsed.data.items.map((item) => {
      const matchedProduct = products.find((p) => p.id === item.product_id);
      const matchedVariant = matchedProduct?.variants.find((v) => v.id === item.variant_id);
      return {
        ...item,
        title: matchedProduct?.title || item.title,
        variant_title: matchedVariant?.title || item.variant_title || null,
        sku: matchedVariant?.sku || item.sku || null,
        image_url: matchedProduct?.image_url || item.image_url || null,
        unit_price: matchedVariant ? matchedVariant.price : item.unit_price,
      };
    });

    const result = await createCustomerOrder(isDev, {
      ...parsed.data,
      items: verifiedItems,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Could not complete checkout",
      500
    );
  }
}
