import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { getStoredShopifyOAuthCredentials } from "@/lib/data-repository";
import { normalizeShopifyDomain, REQUIRED_SHOPIFY_SCOPES } from "@/lib/integrations/shopify";

export async function GET(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const creds = await getStoredShopifyOAuthCredentials(auth.session.isDevFixture);
  const shopDomain = normalizeShopifyDomain(
    url.searchParams.get("shop") || creds.shop_domain
  );

  if (!shopDomain || !/^[a-z0-9-]+\.myshopify\.com$/i.test(shopDomain)) {
    return NextResponse.redirect(
      new URL(
        `/integrations/shopify?oauth=error&reason=${encodeURIComponent(
          "Save a valid *.myshopify.com domain first."
        )}`,
        url.origin
      )
    );
  }

  if (!creds.client_id || !creds.client_secret) {
    return NextResponse.redirect(
      new URL(
        `/integrations/shopify?oauth=error&reason=${encodeURIComponent(
          "Save your Shopify App Client ID and Client Secret first."
        )}`,
        url.origin
      )
    );
  }

  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || url.origin).replace(/\/$/, "");
  const redirectUri = `${appOrigin}/api/integrations/shopify/oauth/callback`;
  const state = crypto.randomBytes(16).toString("hex");

  const authorizeUrl = new URL(`https://${shopDomain}/admin/oauth/authorize`);
  authorizeUrl.searchParams.set("client_id", creds.client_id);
  authorizeUrl.searchParams.set("scope", REQUIRED_SHOPIFY_SCOPES.join(","));
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizeUrl.toString());
  response.cookies.set("kc_shopify_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: appOrigin.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });
  return response;
}
