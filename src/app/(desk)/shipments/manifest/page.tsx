"use client";

import React, { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";

interface ManifestShipment {
  id: string;
  barcode_no: string;
  order_number?: string;
  receiver_name: string;
  receiver_city: string;
  receiver_pincode: string;
  receiver_mobile_no: string;
  article_type: string;
  physical_weight: number;
  calculated_tariff?: number;
  cod_amount?: number;
  shopify_fulfilled: boolean;
}

export default function DispatchManifestPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<{
    count: number;
    total_weight_grams: number;
    total_tariff_inr: number;
    total_cod_inr: number;
    shipments: ManifestShipment[];
  } | null>(null);

  useEffect(() => {
    fetch(`/api/ops/manifest?date=${encodeURIComponent(date)}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, [date]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-ink">India Post Dispatch Manifest</h2>
          <p className="text-xs text-subtle">
            Printable handover sheet &amp; CSV export for daily Post Office dispatch
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs text-ink"
          />
          <a
            href={`/api/ops/manifest?date=${encodeURIComponent(date)}&format=csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d80076]"
          >
            <Printer className="h-3.5 w-3.5" /> Print Manifest
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-rule bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between border-b border-rule pb-4">
          <div>
            <div className="text-lg font-bold text-ink">K. Chinnadurai &amp; Co.</div>
            <div className="text-xs text-subtle">Dispatch Manifest · Date: {date}</div>
          </div>
          <div className="flex gap-6 text-xs">
            <div>
              <span className="text-subtle">Parcels:</span>{" "}
              <strong className="text-ink">{data?.count || 0}</strong>
            </div>
            <div>
              <span className="text-subtle">Weight:</span>{" "}
              <strong className="text-ink">{data?.total_weight_grams || 0} g</strong>
            </div>
            <div>
              <span className="text-subtle">Tariff:</span>{" "}
              <strong className="text-ink">₹{data?.total_tariff_inr || 0}</strong>
            </div>
            <div>
              <span className="text-subtle">COD:</span>{" "}
              <strong className="text-ink">₹{data?.total_cod_inr || 0}</strong>
            </div>
          </div>
        </div>

        {(data?.shipments || []).length === 0 ? (
          <p className="py-10 text-center text-xs text-subtle">
            No parcels booked on {date}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rule text-subtle">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Barcode</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Receiver</th>
                  <th className="py-2 pr-3">PIN</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2 pr-3">Tariff</th>
                  <th className="py-2">COD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {(data?.shipments || []).map((s, idx) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3">{idx + 1}</td>
                    <td className="py-2 pr-3 font-mono font-semibold">{s.barcode_no}</td>
                    <td className="py-2 pr-3">{s.order_number || "—"}</td>
                    <td className="py-2 pr-3">{s.receiver_name} ({s.receiver_city})</td>
                    <td className="py-2 pr-3">{s.receiver_pincode}</td>
                    <td className="py-2 pr-3">{s.physical_weight} g</td>
                    <td className="py-2 pr-3">₹{s.calculated_tariff ?? 0}</td>
                    <td className="py-2">₹{s.cod_amount ?? 0}</td>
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
