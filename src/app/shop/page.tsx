import { CustomerShopView } from "@/components/customer-shop-view";
import { getPublicStorefrontData, isDevFixtureMode } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "K. Chinnadurai & Co. — Official Store & Live Order Tracking",
  description:
    "Browse authentic collections, place orders, and track dispatch progress in real time.",
};

export default async function CustomerShopPage() {
  const data = await getPublicStorefrontData(isDevFixtureMode(), false);
  return (
    <CustomerShopView
      initialConfig={data.config}
      initialProducts={data.products}
      shopifyConnected={data.shopifyConnected}
    />
  );
}
