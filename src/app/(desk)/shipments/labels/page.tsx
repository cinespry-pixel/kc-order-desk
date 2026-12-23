import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { getCurrentSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";

export const dynamic = "force-dynamic";

export default async function ShippingLabelsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const shipments = listIndiaPostShipments();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-ink">Shipping Labels</h2>
        <p className="text-xs text-subtle">
          Download or reprint official India Post PDF address labels
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shipments.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-rule bg-surface p-12 text-center text-xs text-subtle">
            No generated shipping labels yet.
          </div>
        ) : (
          shipments.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-rule bg-surface p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-ink">
                  {s.barcode_no}
                </span>
                <span className="text-xs font-medium text-subtle">
                  {s.order_number || "Direct"}
                </span>
              </div>
              <div className="text-xs text-muted">
                <div className="font-medium text-ink">{s.receiver_name}</div>
                {s.receiver_city} · PIN {s.receiver_pincode} · {s.physical_weight}g
              </div>
              {s.label_available ? (
                <a
                  href={`/api/integrations/indiapost/shipments?barcode=${encodeURIComponent(
                    s.barcode_no
                  )}&download=pdf`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#F80088] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d80076]"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF Label
                </a>
              ) : (
                <div className="rounded-lg bg-panel px-3 py-2 text-center text-[11px] text-subtle">
                  Label pending — regenerate from India Post Dispatch
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
