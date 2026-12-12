import React from "react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-ink shadow-sm">
        <span className="text-[12px] font-bold tracking-tight">KC</span>
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-ink">
            KC Order Desk
          </div>
          <div className="truncate text-[11px] font-medium text-muted">
            K. Chinnadurai &amp; Co.
          </div>
        </div>
      )}
    </div>
  );
}
