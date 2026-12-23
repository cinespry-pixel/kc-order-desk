import { redirect } from "next/navigation";
import { IndiaPostIntegrationView } from "@/components/indiapost-integration-view";
import { getCurrentSession, listOrdersForSession } from "@/lib/data-repository";
import {
  getMaskedIndiaPostConfig,
  listIndiaPostShipments,
} from "@/lib/integrations/indiapost-store";
import { prepareShipmentDraft } from "@/lib/shipment-prep";

export const dynamic = "force-dynamic";

export default async function IndiaPostIntegrationPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/process");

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
    cod_amount: number | null;
    cod_needs_confirmation: boolean;
  }> = [];

  try {
    const orders = await listOrdersForSession(session, {
      fulfillmentStatus: "unfulfilled",
    });
    unfulfilledOrders = orders.slice(0, 100).map((o) => {
      const draft = prepareShipmentDraft(o);
      return {
        id: o.id,
        order_number: o.shopify_order_number || o.id,
        customer_name: draft.recipient_name,
        customer_phone: draft.recipient_phone || "",
        city: draft.city,
        state: draft.state,
        pincode: draft.pincode,
        address: [draft.address_line_1, draft.address_line_2].filter(Boolean).join(", "),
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
    />
  );
}
