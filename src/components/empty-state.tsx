import React from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-rule-strong bg-surface px-4 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center border border-rule bg-panel text-muted">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-[14px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[12px] text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
