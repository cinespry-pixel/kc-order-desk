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
          ? "fixed inset-0 z-[100] flex flex-col items-center justify-center kc-loader-backdrop px-4 text-ink"
          : "relative flex min-h-[70vh] w-full flex-col items-center justify-center kc-loader-backdrop px-4 text-ink"
      }
    >
      {/* Top full-bleed hairline sweep */}
      <div className="fixed left-0 right-0 top-0 z-[101] h-[2px] overflow-hidden bg-rule">
        <div className="h-full w-1/2 bg-accent animate-kc-sweep" />
      </div>

      {/* Center crisp architectural frame with corner ticks */}
      <div className="relative flex w-full max-w-[300px] flex-col items-center border border-rule-strong bg-surface px-8 py-8">
        <span aria-hidden className="pointer-events-none absolute -left-px -top-px h-2.5 w-2.5 border-l-2 border-t-2 border-accent" />
        <span aria-hidden className="pointer-events-none absolute -right-px -top-px h-2.5 w-2.5 border-r-2 border-t-2 border-accent" />
        <span aria-hidden className="pointer-events-none absolute -bottom-px -left-px h-2.5 w-2.5 border-b-2 border-l-2 border-accent" />
        <span aria-hidden className="pointer-events-none absolute -bottom-px -right-px h-2.5 w-2.5 border-b-2 border-r-2 border-accent" />

        {/* Animated KC Emblem */}
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div
            aria-hidden
            className="absolute inset-0 border border-accent animate-kc-ring"
          />
          <div className="relative flex h-14 w-14 items-center justify-center border border-ink bg-accent text-accent-ink animate-kc-seal">
            <span className="font-mono text-xl font-semibold tracking-tight">KC</span>
          </div>
        </div>

        <div className="mt-5 text-center">
          <div className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink">
            KC Order Desk
          </div>
          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            K. Chinnadurai &amp; Co.
          </div>
        </div>

        {/* Hairline loading bar */}
        <div className="mt-6 h-[2px] w-full overflow-hidden bg-panel">
          <div className="h-full w-1/2 bg-accent animate-kc-sweep" />
        </div>

        <div className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">
          <span className="inline-block h-1.5 w-1.5 bg-accent animate-pulse" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
