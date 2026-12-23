import { redirect } from "next/navigation";
import { IndiaPostIntegrationView } from "@/components/indiapost-integration-view";
import { getCurrentSession, listOrdersForSession } from "@/lib/data-repository";
import {
  getMaskedIndiaPostConfig,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";
import { prepareShipmentDraft } from "@/lib/shipment-prep";

export const dynamic = "force-dynamic";

export default async function IndiaPostIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string; tab?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/process");

  const sp = await searchParams;
  const requestedOrderId = sp.orderId || "";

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
    address2: string;
    total_amount: number;
    payment_status: string;
    cod_amount: number | null;
    cod_needs_confirmation: boolean;
  }> = [];

  try {
    const allOrders = await listOrdersForSession(session);
    const unfulfilled = allOrders.filter(
      (o) => (o.shopify_fulfillment_status || "").toLowerCase() !== "fulfilled"
    );
    const targetOrder = requestedOrderId
      ? allOrders.find((o) => o.id === requestedOrderId)
      : undefined;

    const combined = [
      ...(targetOrder ? [targetOrder] : []),
      ...unfulfilled.filter((o) => o.id !== requestedOrderId),
    ].slice(0, 120);

    unfulfilledOrders = combined.map((o) => {
      const draft = prepareShipmentDraft(o);
      return {
        id: o.id,
        order_number: o.shopify_order_number || o.id,
        customer_name: draft.recipient_name,
        customer_phone: draft.recipient_phone || "",
        city: draft.city,
        state: draft.state,
        pincode: draft.pincode,
        address: draft.address_line_1,
        address2: draft.address_line_2,
        total_amount: Number(o.total_amount || 0),
        payment_status: o.shopify_payment_status,
        cod_amount: draft.cod_amount,
        cod_needs_confirmation: draft.cod_needs_confirmation,
      };
    });
  } catch {
    unfulfilledOrders = [];
  }

  return (
    <IndiaPostIntegrationView
      initialConfig={config}
      initialShipments={shipments}
      unfulfilledOrders={unfulfilledOrders}
      userRole={session.user.role_id}
      initialOrderId={requestedOrderId}
      initialTab={sp.tab === "config" ? "config" : undefined}
    />
  );
}
