import { redirect } from "next/navigation";
import { AppStudioView } from "@/components/app-studio-view";
import {
  getCurrentSession,
  getPublicStorefrontData,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AppStudioPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (!["managing_director", "team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    redirect("/workspace");
  }

  const { config, products, shopifyConnected } = await getPublicStorefrontData(
    session.isDevFixture,
    false
  );

  return (
    <AppStudioView
      initialConfig={config}
      shopifyProductCount={products.filter((p) => p.source === "shopify").length}
      shopifyConnected={shopifyConnected}
      userRole={session.user.role_id}
    />
  );
}
