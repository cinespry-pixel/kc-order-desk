import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { getCurrentSession, listOrdersForSession } from "@/lib/data-repository";
import { getAllOpsOrderStates } from "@/lib/ops-store";
import { prepareShipmentDraft, type ExceptionType } from "@/lib/shipment-prep";

export const dynamic = "force-dynamic";

const EXCEPTION_LABELS: Record<ExceptionType, string> = {
  missing_phone: "Missing Customer Mobile Number",
  invalid_pincode: "Invalid or Missing PIN Code",
  address_issue: "Address Inconsistencies",
  pending_non_cod_payment: "Pending Non-COD Online Payment",
  uncertain_cod_amount: "Uncertain / Unconfirmed COD Amount",
  pending_customization: "Pending Customization Verification",
  missing_actual_weight: "Missing Actual Parcel Weight",
  overdue: "Overdue SLA Orders",
  failed_indiapost_booking: "Failed India Post Booking",
  failed_shopify_fulfillment: "Failed Shopify Fulfillment Update",
  cancelled: "Cancelled Orders",
  duplicate_shipment_attempt: "Duplicate Shipment Attempt",
};

export default async function NeedsAttentionPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const orders = await listOrdersForSession(session);
  const states = getAllOpsOrderStates();

  const grouped = new Map<ExceptionType, Array<{ id: string; order_number: string; customer: string; note: string }>>();

  for (const o of orders) {
    if (o.shopify_fulfillment_status === "fulfilled") continue;
    const draft = prepareShipmentDraft(o, states[o.id]);
    for (const ex of draft.exceptions) {
      if (ex === "missing_actual_weight") continue; // Handled inside dispatch confirmation
      const list = grouped.get(ex) || [];
      list.push({
        id: o.id,
        order_number: o.shopify_order_number,
        customer: o.customer_name,
        note: draft.missing_fields.join(", ") || EXCEPTION_LABELS[ex],
      });
      grouped.set(ex, list);
    }
  }

  const entries = Array.from(grouped.entries()).sort((a, b) => b[1].length - a[1].length);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-ink">Needs Attention Queue</h2>
        <p className="text-xs text-subtle">
          Orders automatically flagged for missing address, phone, PIN, COD uncertainty, overdue SLA, or failed updates
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-rule bg-surface p-12 text-center text-sm text-subtle">
          No exceptions found — all active orders are clean and ready to process!
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {entries.map(([type, items]) => (
            <div key={type} className="rounded-xl border border-rule bg-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  {EXCEPTION_LABELS[type]}
                </div>
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                  {items.length}
                </span>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-rule text-xs">
                {items.slice(0, 20).map((it) => (
                  <div key={it.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold text-ink">{it.order_number}</span>
                      <span className="ml-2 text-muted">{it.customer}</span>
                    </div>
                    <Link
                      href={`/orders?search=${encodeURIComponent(it.order_number)}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#F80088] hover:underline"
                    >
                      Resolve <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
