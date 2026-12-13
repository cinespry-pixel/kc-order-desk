import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KC Workspace by Siva Keerthivasan",
    short_name: "KC Workspace",
    description:
      "Internal ecommerce operations, team hub, live storefront studio, and order management desk by Siva Keerthivasan & KC IT Team.",
    start_url: "/",
    display: "standalone",
    background_color: "#0d0e11",
    theme_color: "#cf1872",
    icons: [
      {
        src: "/icons/admin-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/admin-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
