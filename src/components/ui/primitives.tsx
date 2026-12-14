"use client";

import React, { useEffect, useState } from "react";
import { animate, motion } from "motion/react";
import { cn } from "@/lib/utils";

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className={cn("space-y-6", className)}
    >
      {children}
    </motion.div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  badge,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[13px] font-medium text-muted">{eyebrow}</p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] sm:text-[30px] font-semibold leading-tight tracking-[-0.025em] text-ink">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-muted">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function SurfaceCard({
  children,
  className,
  padding = "md",
}: {
  children: React.ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg";
}) {
  const padMap = {
    none: "",
    sm: "p-3.5",
    md: "p-5",
    lg: "p-6",
  };
  return (
    <section
      className={cn(
        "rounded-[14px] border border-rule bg-surface shadow-card transition-colors duration-150",
        padMap[padding],
        className
      )}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b border-rule px-5 py-4",
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="text-[18px] sm:text-[19px] font-semibold tracking-[-0.015em] text-ink">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
  }
>(function Button(
  { variant = "secondary", size = "md", className, children, type = "button", ...props },
  ref
) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-accent text-accent-ink hover:bg-accent-hover shadow-sm border border-transparent",
    secondary:
      "bg-surface text-ink border border-rule-strong hover:bg-panel shadow-sm",
    subtle:
      "bg-panel text-ink border border-transparent hover:bg-panel-hover",
    ghost:
      "bg-transparent text-muted border border-transparent hover:bg-panel hover:text-ink",
    danger:
      "bg-crimson-soft text-crimson border border-crimson/25 hover:bg-crimson hover:text-white",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "h-[34px] px-3 text-[13.5px] rounded-[8px] gap-1.5",
    md: "h-10 px-4 text-[14.5px] rounded-[10px] gap-2",
    lg: "h-11 px-5 text-[15px] rounded-[11px] gap-2",
  };

  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-IN");

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-[10px] bg-panel",
        className
      )}
    />
  );
}

export function UserAvatar({
  name,
  initials,
  size = "md",
  online,
  accent = false,
}: {
  name?: string;
  initials?: string;
  size?: "xs" | "sm" | "md" | "lg";
  online?: boolean;
  accent?: boolean;
}) {
  const label =
    initials ||
    (name || "KC")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("");

  const sizeMap = {
    xs: "h-6 w-6 text-[10px]",
    sm: "h-7 w-7 text-[11px]",
    md: "h-8 w-8 text-[11px]",
    lg: "h-10 w-10 text-[13px]",
  };

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight",
        sizeMap[size],
        accent
          ? "bg-accent text-accent-ink"
          : "bg-accent-soft text-accent border border-accent/20"
      )}
    >
      {label}
      {typeof online === "boolean" && (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface",
            online ? "bg-emerald" : "bg-subtle"
          )}
        />
      )}
    </span>
  );
}

export interface StudioTabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: string | number;
  icon?: React.ComponentType<{ className?: string }>;
}

export function StudioTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId = "kc-studio-tab",
  accentClass = "bg-surface text-ink shadow-sm border border-rule-strong",
}: {
  tabs: Array<StudioTabItem<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  layoutId?: string;
  accentClass?: string;
}) {
  return (
    <div
      role="tablist"
      className="flex w-full items-center gap-1 overflow-x-auto rounded-[12px] border border-rule bg-panel/70 p-1"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-2 rounded-[9px] px-3.5 py-2 text-[14px] font-medium transition-colors",
              active ? "text-ink font-semibold" : "text-muted hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className={cn("absolute inset-0 rounded-[9px]", accentClass)}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {Icon && <Icon className="h-4 w-4 shrink-0" />}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== "" && (
                <span className="rounded-full bg-panel px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted">
                  {tab.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  sublabel,
  tone = "neutral",
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  tone?: "neutral" | "accent" | "emerald" | "amber" | "crimson" | "steel";
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const toneIcon: Record<string, string> = {
    neutral: "bg-panel text-muted",
    accent: "bg-accent-soft text-accent",
    emerald: "bg-emerald-soft text-emerald",
    amber: "bg-amber-soft text-amber",
    crimson: "bg-crimson-soft text-crimson",
    steel: "bg-steel-soft text-steel",
  };
  return (
    <div className="rounded-[14px] border border-rule bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {Icon && (
          <span
            className={cn(
              "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]",
              toneIcon[tone]
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-2 kc-metric-value">{value}</div>
      {sublabel && <p className="mt-1.5 text-[12.5px] text-muted">{sublabel}</p>}
    </div>
  );
}

export type CapabilityState =
  | "verified"
  | "awaiting_credentials"
  | "awaiting_approval"
  | "requires_infrastructure"
  | "unsupported";

export function CapabilityBadge({ state }: { state: CapabilityState }) {
  const cfg: Record<CapabilityState, { label: string; cls: string }> = {
    verified: {
      label: "Implemented & Verified",
      cls: "bg-emerald-soft text-emerald border-emerald/25",
    },
    awaiting_credentials: {
      label: "Awaiting Credentials",
      cls: "bg-amber-soft text-amber border-amber/25",
    },
    awaiting_approval: {
      label: "Awaiting Meta / Provider Approval",
      cls: "bg-steel-soft text-steel border-steel/25",
    },
    requires_infrastructure: {
      label: "Requires Dedicated Worker",
      cls: "bg-amber-soft text-amber border-amber/25",
    },
    unsupported: {
      label: "Unsupported by Official API",
      cls: "bg-crimson-soft text-crimson border-crimson/25",
    },
  };
  const item = cfg[state];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[7px] border px-2 py-0.5 text-[11.5px] font-medium",
        item.cls
      )}
    >
      {item.label}
    </span>
  );
}
