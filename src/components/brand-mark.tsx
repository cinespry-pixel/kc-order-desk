import React from "react";

export function BrandMark({
  compact = false,
  title = "KC Workspace",
  subtitle = "by Siva Keerthivasan",
}: {
  compact?: boolean;
  title?: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/kc-logo.png"
        alt="KC Logo"
        className="h-9 w-9 shrink-0 rounded-full border border-rule-strong bg-surface object-contain shadow-sm"
      />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-ink">
            {title}
          </div>
          <div className="truncate text-[11px] font-medium text-muted">
            {subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
