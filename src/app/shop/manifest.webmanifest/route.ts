import { NextResponse } from "next/server";
import { getCustomerAppConfig, isDevFixtureMode } from "@/lib/data-repository";

export async function GET() {
  const cfg = await getCustomerAppConfig(isDevFixtureMode());
  const manifest = {
    name: cfg.brand_name || "K. Chinnadurai & Co.",
    short_name: "KC Shop",
    description: cfg.brand_tagline,
    start_url: "/shop",
    scope: "/shop",
    display: "standalone",
    background_color: "#f7f7f5",
    theme_color: cfg.accent_color || "#cf1872",
    icons: [
      {
        src: "/icons/shop-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/shop-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "no-store",
    },
  });
}
