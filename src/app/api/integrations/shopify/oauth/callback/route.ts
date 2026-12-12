import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { completeShopifyOAuthCallback } from "@/lib/data-repository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || url.origin).replace(/\/$/, "");
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) {
    return NextResponse.redirect(new URL("/login", appOrigin));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("kc_shopify_oauth_state")?.value;
  const receivedState = url.searchParams.get("state");

  if (!expectedState || !receivedState || expectedState !== receivedState) {
    const failRes = NextResponse.redirect(
      new URL(
        `/integrations/shopify?oauth=error&reason=${encodeURIComponent(
          "OAuth state mismatch. Retry Connect with Shopify OAuth."
        )}`,
        appOrigin
      )
    );
    failRes.cookies.delete("kc_shopify_oauth_state");
    return failRes;
  }

  try {
    await completeShopifyOAuthCallback(auth.session, url.searchParams);
    const okRes = NextResponse.redirect(
      new URL("/integrations/shopify?oauth=connected", appOrigin)
    );
    okRes.cookies.delete("kc_shopify_oauth_state");
    return okRes;
  } catch (err) {
    const errRes = NextResponse.redirect(
      new URL(
        `/integrations/shopify?oauth=error&reason=${encodeURIComponent(
          err instanceof Error ? err.message : "OAuth callback failed"
        )}`,
        appOrigin
      )
    );
    errRes.cookies.delete("kc_shopify_oauth_state");
    return errRes;
  }
}
