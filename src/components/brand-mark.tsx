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
          <div className="truncate text-[13.5px] leading-none kc-wordmark-shine">
            {title}
          </div>
          <div className="mt-1 truncate text-[10.5px] font-medium tracking-[0.02em] text-muted">
            {subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
