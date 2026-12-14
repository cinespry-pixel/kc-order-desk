"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";

export function KcLogoScannerOrb({
  size = "md",
  active = true,
}: {
  size?: "sm" | "md" | "lg";
  active?: boolean;
}) {
  const outerClass =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-12 w-12" : "h-10 w-10";
  const beamHeight = size === "sm" ? "h-3" : "h-4";

  return (
    <div
      className={`relative shrink-0 ${outerClass} select-none`}
      aria-hidden="true"
    >
      {/* Orbital Gemini conic halo ring */}
      <div
        className={`absolute inset-0 rounded-full p-[2px] ${
          active ? "kc-gemini-ring" : "bg-rule-strong"
        }`}
      >
        <div className="h-full w-full rounded-full bg-surface" />
      </div>

      {/* Inner clipped KC circular seal + laser scan sweep */}
      <div className="absolute inset-[3px] overflow-hidden rounded-full border border-rule bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/kc-logo.png"
          alt="KC Logo"
          className="h-full w-full object-contain p-[1px]"
        />
        {active && (
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 ${beamHeight} border-b-[1.5px] border-accent kc-scan-beam`}
          />
        )}
      </div>

      {/* 4-point Gemini sparkle indicator */}
      {active && (
        <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-rule bg-surface shadow-sm kc-sparkle-pulse">
          <svg
            viewBox="0 0 16 16"
            className="h-2.5 w-2.5 text-accent"
            fill="currentColor"
          >
            <path d="M8 0.5L9.7 6.3L15.5 8L9.7 9.7L8 15.5L6.3 9.7L0.5 8L6.3 6.3L8 0.5Z" />
          </svg>
        </span>
      )}
    </div>
  );
}

export function KcGeminiScanner({
  activityLabel,
  traces = [],
  streamingText = "",
  compact = false,
}: {
  activityLabel?: string | null;
  traces?: Array<{ source: string; duration_ms?: number }>;
  streamingText?: string;
  compact?: boolean;
}) {
  const hasStream = streamingText.trim().length > 0;
  const label =
    activityLabel ||
    (hasStream
      ? "Streaming Gemini response…"
      : "Fetching live KC Workspace details…");

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      role="status"
      aria-live="polite"
      className={compact ? "space-y-2.5" : "space-y-3"}
    >
      {/* Header row: KC Logo Scanner Orb + real live phase label */}
      <div className="flex items-center gap-3">
        <KcLogoScannerOrb size={compact ? "sm" : "md"} active />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[12.5px] font-semibold text-ink">
              {label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-accent/25 bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              {hasStream ? "Live" : "Scanning"}
            </span>
          </div>
          {!compact && !hasStream && (
            <p className="mt-0.5 text-[11px] text-muted">
              Querying verified KC database tools &amp; Gemini reasoning pipeline
            </p>
          )}
        </div>
      </div>

      {/* Real completed tool traces */}
      {traces.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {traces.map((tr, i) => (
            <motion.span
              key={`${tr.source}-${i}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-1 rounded-[7px] border border-rule bg-panel px-2 py-0.5 text-[11px] font-medium text-ink"
            >
              <CheckCircle2 className="h-3 w-3 text-emerald" />
              <span>{tr.source}</span>
              {typeof tr.duration_ms === "number" && (
                <span className="tabular-nums text-subtle">
                  {tr.duration_ms}ms
                </span>
              )}
            </motion.span>
          ))}
        </div>
      )}

      {/* Gemini tapered liquid shimmer lines until first token arrives */}
      <AnimatePresence initial={false}>
        {!hasStream && (
          <motion.div
            key="gemini-shimmer-lines"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-2 overflow-hidden pt-0.5"
          >
            <div className="h-2.5 w-[92%] rounded-full kc-gemini-bar" />
            <div className="h-2.5 w-[76%] rounded-full kc-gemini-bar" />
            {!compact && (
              <div className="h-2.5 w-[54%] rounded-full kc-gemini-bar" />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
