import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ShipmentTrackingPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const shipments = listIndiaPostShipments();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">Shipment Tracking</h2>
          <p className="text-xs text-subtle">
            Live India Post tracking statuses across all booked consignments
          </p>
        </div>
        <Link
          href="/integrations/indiapost"
          className="rounded-lg bg-[#F80088] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d80076]"
        >
          Live Lookup Tool
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        {shipments.length === 0 ? (
          <p className="px-6 py-12 text-center text-xs text-subtle">
            No booked shipments yet. Book your first parcel under India Post Dispatch.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rule bg-panel/60 text-subtle">
                  <th className="px-4 py-2.5">Barcode</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Receiver</th>
                  <th className="px-4 py-2.5">Service</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Shopify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shipments.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-ink">
                      {s.barcode_no}
                    </td>
                    <td className="px-4 py-3">{s.order_number || "—"}</td>
                    <td className="px-4 py-3">
                      {s.receiver_name} · {s.receiver_city} ({s.receiver_pincode})
                    </td>
                    <td className="px-4 py-3">{s.article_type}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-panel px-2 py-0.5 font-medium text-ink">
                        {s.tracking_status || "Booked"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {s.shopify_fulfilled ? (
                        <span className="text-emerald-700 font-semibold">Fulfilled</span>
                      ) : (
                        <span className="text-amber-700">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
