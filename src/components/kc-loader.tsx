"use client";

import React from "react";
import { motion } from "motion/react";

export function KcLoaderScreen({
  label = "Loading workspace…",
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
      {/* Top 2px loading bar */}
      <div className="fixed left-0 right-0 top-0 z-[101] h-[2px] overflow-hidden bg-rule">
        <div className="h-full w-1/2 bg-accent animate-kc-sweep" />
      </div>

      {/* Clean elevated modal card (no glassmorphism) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex w-full max-w-[300px] flex-col items-center rounded-[18px] border border-rule bg-surface px-8 py-7 shadow-elevated"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/kc-logo.png"
          alt="KC Workspace Logo"
          className="h-14 w-14 rounded-full border border-rule-strong object-contain shadow-sm animate-kc-seal"
        />

        <div className="mt-4 text-center">
          <div className="text-[16px] leading-none kc-wordmark-shine">
            KC Workspace
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-muted">
            by Siva Keerthivasan
          </div>
        </div>

        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-panel">
          <div className="h-full w-1/2 rounded-full bg-accent animate-kc-sweep" />
        </div>

        <div className="mt-3 flex items-center gap-2 text-[12px] font-medium text-muted">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
          <span>{label}</span>
        </div>
      </motion.div>
    </div>
  );
}
