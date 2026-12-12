import React from "react";

export function BrandMark({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-ink bg-accent text-accent-ink">
        <span className="font-mono text-[11px] font-semibold tracking-tight">KC</span>
      </div>
      {!compact && (
        <div className="min-w-0 leading-none">
          <div className="truncate text-[13px] font-semibold tracking-[0.06em] uppercase text-ink">
            KC Order Desk
          </div>
          <div className="mt-1 truncate font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            K. Chinnadurai &amp; Co.
          </div>
        </div>
      )}
    </div>
  );
}
