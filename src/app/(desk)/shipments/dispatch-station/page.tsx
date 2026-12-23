"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Printer, ScanLine, Truck } from "lucide-react";

interface ScanResult {
  ok: boolean;
  duplicate?: boolean;
  barcode: string;
  message: string;
  orderNumber?: string;
}

export default function DispatchStationPage() {
  const [barcode, setBarcode] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    const code = barcode.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    try {
      const res = await fetch("/api/ops/dispatch/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode_no: code, notify_customer: true }),
      });
      const d = await res.json();
      if (!res.ok) {
        setResults((prev) => [
          {
            ok: false,
            duplicate: Boolean(d.duplicate),
            barcode: code,
            message: d.error || "Dispatch confirmation failed",
          },
          ...prev,
        ]);
      } else {
        setResults((prev) => [
          {
            ok: true,
            barcode: code,
            orderNumber: d.shipment?.order_number,
            message: d.shopify_fulfilled
              ? "Dispatched, added to manifest & Shopify fulfilled!"
              : "Dispatched & added to manifest (Shopify retry queued).",
          },
          ...prev,
        ]);
      }
      setBarcode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Barcode Dispatch Station</h2>
          <p className="text-xs text-subtle">
            Scan India Post label barcode to confirm handover, block duplicate scans &amp; fulfill Shopify
          </p>
        </div>
        <Link
          href="/shipments/manifest"
          className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-panel"
        >
          <Printer className="h-3.5 w-3.5" /> Today&apos;s Manifest
        </Link>
      </div>

      <form
        onSubmit={handleScan}
        className="rounded-2xl border border-rule bg-surface p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ScanLine className="h-5 w-5 text-[#F80088]" />
          Scan Shipping Label Barcode
        </div>
        <div className="flex gap-3">
          <input
            autoFocus
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Scan barcode e.g. EK123456789IN"
            className="w-full rounded-xl border border-rule bg-panel px-4 py-3 font-mono text-base text-ink focus:border-[#F80088] focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !barcode.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F80088] px-6 py-3 text-sm font-bold text-white hover:bg-[#d80076] disabled:opacity-50"
          >
            <Truck className="h-4 w-4" />
            {busy ? "Checking..." : "Confirm Dispatch"}
          </button>
        </div>
      </form>

      <div className="space-y-2.5">
        {results.map((r, i) => (
          <div
            key={`${r.barcode}-${i}`}
            className={`flex items-center gap-3 rounded-xl border p-4 text-xs ${
              r.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {r.ok ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
            )}
            <div>
              <div className="font-mono font-bold">
                {r.barcode} {r.orderNumber ? `(${r.orderNumber})` : ""}
              </div>
              <div>{r.message}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
