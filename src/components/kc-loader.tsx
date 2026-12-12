"use client";

import React from "react";

export function KcLoaderScreen({
  label = "Loading Ledger…",
  overlay = false,
}: {
  label?: string;
  overlay?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={
        overlay
          ? "fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas/95 text-ink"
          : "flex min-h-[65vh] w-full flex-col items-center justify-center bg-canvas text-ink"
      }
    >
      {/* Top hairline progress bar */}
      <div className="fixed left-0 right-0 top-0 z-50 h-[2px] overflow-hidden bg-rule">
        <div className="h-full w-1/2 bg-accent animate-kc-sweep" />
      </div>

      <div className="flex flex-col items-center border border-rule-strong bg-surface px-8 py-7">
        {/* Animated KC Geometric Monogram */}
        <div className="relative flex h-14 w-14 items-center justify-center border-2 border-ink bg-accent text-accent-ink animate-kc-seal">
          <span className="font-mono text-xl font-semibold tracking-tight">KC</span>
        </div>

        <div className="mt-4 text-center">
          <div className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink">
            KC Order Desk
          </div>
          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            K. Chinnadurai &amp; Co.
          </div>
        </div>

        {/* Hairline loading bar */}
        <div className="mt-5 h-[3px] w-48 overflow-hidden bg-panel border border-rule">
          <div className="h-full w-1/2 bg-accent animate-kc-sweep" />
        </div>

        <div className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
          {label}
        </div>
      </div>
    </div>
  );
}
