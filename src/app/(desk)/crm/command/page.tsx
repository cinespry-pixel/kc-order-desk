"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Clock,
  MessageSquare,
  PhoneMissed,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";

interface CommandData {
  unread_messages: number;
  waiting_customers: number;
  missed_calls: number;
  pending_follow_ups: number;
  ai_handled: number;
  pending_shopify_orders: number;
  overdue_orders: number;
  needs_attention_orders: number;
  staff_activity: Array<{
    staff_name: string;
    conversations_handled: number;
    unique_enquiries_resolved: number;
    avg_first_response_sec: number | null;
    follow_ups_completed: number;
    total_actions: number;
  }>;
  channels: Array<{
    channel: string;
    label: string;
    connected: boolean;
    status_label: string;
  }>;
}

export default function CommandCenterPage() {
  const [data, setData] = useState<CommandData | null>(null);

  async function load() {
    const res = await fetch("/api/crm/command-center", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  const kpis = [
    { label: "Unread Messages", value: data?.unread_messages ?? "—", icon: MessageSquare },
    { label: "Waiting Customers", value: data?.waiting_customers ?? "—", icon: Clock },
    { label: "Missed Calls", value: data?.missed_calls ?? "—", icon: PhoneMissed },
    { label: "Pending Follow-ups", value: data?.pending_follow_ups ?? "—", icon: Activity },
    { label: "Pending Shopify Orders", value: data?.pending_shopify_orders ?? "—", icon: ShoppingBag },
    { label: "AI-Handled Chats", value: data?.ai_handled ?? "—", icon: Bot },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Team Lead Command Center</h2>
          <p className="text-xs text-subtle">
            Real-time CRM, support, Shopify orders &amp; channel integration health
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-xl border border-rule bg-surface p-4">
              <Icon className="h-4 w-4 text-[#F80088]" />
              <div className="mt-3 text-2xl font-bold tabular-nums text-ink">{k.value}</div>
              <div className="text-[11px] text-subtle">{k.label}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-rule bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">CRM Staff Activity</h3>
            <Link
              href="/crm/accountability"
              className="text-xs font-semibold text-[#F80088] hover:underline"
            >
              Full Report →
            </Link>
          </div>
          <div className="divide-y divide-rule text-xs">
            {(data?.staff_activity || []).map((s) => (
              <div key={s.staff_name} className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-ink">{s.staff_name}</span>
                <span className="text-muted">
                  {s.conversations_handled} handled · {s.unique_enquiries_resolved} resolved
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-ink">Channel Integration Health</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            {(data?.channels || []).map((c) => (
              <div
                key={c.channel}
                className="flex items-center justify-between rounded-lg border border-rule bg-panel/50 px-3 py-2"
              >
                <span className="font-medium text-ink">{c.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    c.connected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {c.status_label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
