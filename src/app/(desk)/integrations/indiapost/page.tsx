import { redirect } from "next/navigation";
import { IndiaPostIntegrationView } from "@/components/indiapost-integration-view";
import { getCurrentSession, listOrdersForSession } from "@/lib/data-repository";
import {
  getMaskedIndiaPostConfig,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";

export const dynamic = "force-dynamic";

export default async function IndiaPostIntegrationPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const config = getMaskedIndiaPostConfig();
  const shipments = listIndiaPostShipments();

  let unfulfilledOrders: Array<{
    id: string;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    city: string;
    state: string;
    pincode: string;
    address: string;
    total_amount: number;
    payment_status: string;
  }> = [];

  try {
    const res = await listOrdersForSession(session, {
      fulfillmentStatus: "unfulfilled",
    });
    const list = (Array.isArray(res) ? res : (res as { orders?: unknown[] }).orders || []).slice(0, 50);
    unfulfilledOrders = (list as Array<Record<string, unknown>>).map((o) => ({
      id: String(o.id || ""),
      order_number: String(o.shopify_order_number || o.order_number || o.id || ""),
      customer_name: String(o.customer_name || ""),
      customer_phone: String(o.customer_phone || ""),
      city: String(o.shipping_city || ""),
      state: String(o.shipping_province || o.shipping_state || ""),
      pincode: String(o.shipping_zip || o.shipping_pincode || ""),
      address: String(o.shipping_address_summary || o.shipping_address || ""),
      total_amount: Number(o.total_amount || 0),
      payment_status: String(o.shopify_payment_status || o.payment_status || ""),
    }));
  } catch {
    unfulfilledOrders = [];
  }

  return (
    <IndiaPostIntegrationView
      initialConfig={config}
      initialShipments={shipments}
      unfulfilledOrders={unfulfilledOrders}
      userRole={session.user.role_id}
    />
  );
}
