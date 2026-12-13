"use client";

import React from "react";
import {
  Instagram,
  Mail,
  MessageCircle,
  MessageSquareText,
  PhoneCall,
  Sparkles,
} from "lucide-react";
import type { MarketingChannel } from "@/lib/marketing/types";
import { cn } from "@/lib/utils";

export function formatInr(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;
}

export function formatIstShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ChannelBadge({
  channel,
  compact = false,
}: {
  channel: MarketingChannel | "multi";
  compact?: boolean;
}) {
  const map: Record<
    MarketingChannel | "multi",
    { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    whatsapp: {
      label: "WhatsApp",
      cls: "bg-emerald-soft text-emerald border-emerald/20",
      Icon: MessageCircle,
    },
    instagram: {
      label: "Instagram",
      cls: "bg-accent-soft text-accent border-accent/20",
      Icon: Instagram,
    },
    email: {
      label: "Email",
      cls: "bg-sky-soft text-sky border-sky/20",
      Icon: Mail,
    },
    sms: {
      label: "SMS",
      cls: "bg-amber-soft text-amber border-amber/20",
      Icon: MessageSquareText,
    },
    voice: {
      label: "AI Voice",
      cls: "bg-panel text-ink border-rule-strong",
      Icon: PhoneCall,
    },
    multi: {
      label: "Multi-Channel",
      cls: "bg-panel text-ink border-rule-strong",
      Icon: Sparkles,
    },
  };
  const cfg = map[channel] || map.whatsapp;
  const Icon = cfg.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[7px] border px-2 py-0.5 text-[11px] font-medium",
        cfg.cls
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {!compact && <span>{cfg.label}</span>}
    </span>
  );
}

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toLowerCase();
  const cls =
    normalized === "connected" ||
    normalized === "approved" ||
    normalized === "completed" ||
    normalized === "published" ||
    normalized === "resolved" ||
    normalized === "success" ||
    normalized === "ok" ||
    normalized === "active"
      ? "bg-emerald-soft text-emerald border-emerald/25"
      : normalized === "pending" ||
          normalized === "pending_approval" ||
          normalized === "scheduled" ||
          normalized === "sending" ||
          normalized === "configured" ||
          normalized === "retrying" ||
          normalized === "paused" ||
          normalized === "waiting" ||
          normalized === "review"
        ? "bg-amber-soft text-amber border-amber/25"
        : normalized === "failed" ||
            normalized === "rejected" ||
            normalized === "error" ||
            normalized === "cancelled" ||
            normalized === "suppressed"
          ? "bg-crimson-soft text-crimson border-crimson/25"
          : "bg-panel text-muted border-rule";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[7px] border px-2 py-0.5 text-[11px] font-medium capitalize",
        cls
      )}
    >
      {label || status.replace(/_/g, " ")}
    </span>
  );
}

export function EmptyMarketingState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-rule-strong bg-panel/40 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-rule bg-surface text-muted">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-[14px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-muted">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
