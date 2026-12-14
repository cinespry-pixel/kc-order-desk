"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  IndianRupee,
  Inbox,
  Megaphone,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CustomerOpportunityItem,
  MarketingOverviewMetrics,
} from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  AnimatedNumber,
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import {
  EmptyMarketingState,
  StatusPill,
  formatInr,
  formatIstShort,
} from "./marketing-ui";

export function MarketingOverviewView({
  initialOverview,
  userRole,
}: {
  initialOverview: MarketingOverviewMetrics;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [overview, setOverview] = useState<MarketingOverviewMetrics>(initialOverview);
  const [branch, setBranch] = useState<string>("All Branches");
  const [channel, setChannel] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [togglingStop, setTogglingStop] = useState(false);
  const [opportunities, setOpportunities] = useState<CustomerOpportunityItem[]>([]);

  useEffect(() => {
    fetch("/api/marketing/ai-architect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "opportunities" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.opportunities) setOpportunities(j.opportunities);
      })
      .catch(() => {});
  }, []);

  const canManageControls = userRole === "team_lead" || userRole === "ecommerce_manager";

  async function refreshOverview(nextBranch = branch, nextChannel = channel) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (nextBranch && nextBranch !== "All Branches") params.set("branch", nextBranch);
      if (nextChannel && nextChannel !== "all") params.set("channel", nextChannel);
      const res = await fetch(`/api/marketing/overview?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to refresh overview");
      setOverview(json);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Refresh failed", { variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function toggleControl(
    patch: Partial<{ emergency_stop: boolean; sandbox_mode: boolean }>
  ) {
    if (!canManageControls) return;
    setTogglingStop(true);
    try {
      const res = await fetch("/api/marketing/overview", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update controls");
      setOverview((prev) => ({ ...prev, controls: json.controls }));
      pushToast(
        patch.emergency_stop !== undefined
          ? patch.emergency_stop
            ? "Emergency Stop activated — outbound campaigns paused"
            : "Emergency Stop cleared"
          : patch.sandbox_mode
            ? "Sandbox mode enabled — outbound messages simulated safely"
            : "Live production mode enabled",
        { variant: patch.emergency_stop ? "error" : "success" }
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Control update failed", {
        variant: "error",
      });
    } finally {
      setTogglingStop(false);
    }
  }

  const statTiles = [
    {
      label: "Total Conversations",
      value: overview.total_conversations,
      sub: `${overview.pending_customer_replies} awaiting reply`,
      icon: Inbox,
      href: "/marketing/inbox",
    },
    {
      label: "Active Campaigns",
      value: overview.active_campaigns,
      sub: `${overview.upcoming_campaigns} scheduled upcoming`,
      icon: Megaphone,
      href: "/marketing/campaigns",
    },
    {
      label: "Messages Sent",
      value: overview.messages_sent,
      sub: `${overview.messages_delivered} delivered · ${overview.messages_read} read · ${overview.messages_failed} failed`,
      icon: MessageSquare,
      href: "/marketing/logs",
    },
    {
      label: "CRM Leads & Contacts",
      value: overview.total_contacts,
      sub: `${overview.total_leads_generated} active leads tracked`,
      icon: Users,
      href: "/marketing/audience",
    },
    {
      label: "Attributed Revenue",
      value: overview.campaign_attributed_revenue_inr,
      prefix: "₹",
      sub: `Recovery: ${formatInr(overview.abandoned_recovery_revenue_inr)}`,
      icon: IndianRupee,
      href: "/marketing/reports",
    },
    {
      label: "Marketing Spend",
      value: overview.marketing_expenses_inr,
      prefix: "₹",
      sub: `Est. Cost / Conv: ${formatInr(overview.estimated_cost_per_conversion_inr)}`,
      icon: Activity,
      href: "/marketing/reports",
    },
  ];

  const chartData = overview.channel_breakdown.map((row) => ({
    name: row.channel.toUpperCase(),
    Sent: row.sent,
    Delivered: row.delivered,
    Revenue: row.revenue_inr,
  }));

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Enterprise Omnichannel OS"
        title="Marketing Command Center"
        description="Real-time customer communication, Shopify revenue attribution, provider health, and automation telemetry."
        badge={
          overview.controls.emergency_stop ? (
            <span className="inline-flex items-center gap-1 rounded-[8px] border border-crimson/30 bg-crimson-soft px-2.5 py-1 text-[11px] font-semibold text-crimson">
              <AlertOctagon className="h-3.5 w-3.5" />
              EMERGENCY STOP ACTIVE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-[8px] border border-rule bg-panel px-2.5 py-1 text-[11px] font-medium text-muted">
              <FlaskConical className="h-3.5 w-3.5 text-accent" />
              {overview.controls.sandbox_mode ? "Sandbox Mode" : "Live Mode"}
            </span>
          )
        }
        actions={
          <>
            <select
              aria-label="Filter branch"
              value={branch}
              onChange={(e) => {
                const val = e.target.value;
                setBranch(val);
                void refreshOverview(val, channel);
              }}
              className="h-9 rounded-[10px] border border-rule bg-surface px-3 text-[12.5px] text-ink outline-none focus:border-accent"
            >
              <option value="All Branches">All Branches</option>
              {overview.controls.branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter channel"
              value={channel}
              onChange={(e) => {
                const val = e.target.value;
                setChannel(val);
                void refreshOverview(branch, val);
              }}
              className="h-9 rounded-[10px] border border-rule bg-surface px-3 text-[12.5px] text-ink outline-none focus:border-accent"
            >
              <option value="all">All Channels</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="voice">AI Voice</option>
            </select>
            <Button
              variant="secondary"
              size="md"
              onClick={() => refreshOverview()}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManageControls && (
              <Button
                variant={overview.controls.emergency_stop ? "primary" : "danger"}
                size="md"
                disabled={togglingStop}
                onClick={() =>
                  toggleControl({ emergency_stop: !overview.controls.emergency_stop })
                }
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {overview.controls.emergency_stop ? "Resume Sending" : "Emergency Stop"}
              </Button>
            )}
          </>
        }
      />

      {overview.connected_providers === 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-amber/30 bg-amber-soft/50 px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold text-ink">
              Provider Credentials Not Yet Verified ({overview.connected_providers} /{" "}
              {overview.total_providers} active)
            </p>
            <p className="text-[12.5px] text-muted">
              No outbound Meta WhatsApp, Instagram Graph, Email, SMS, or Voice credentials are connected yet. Configure keys and run live connection diagnostics in Integrations & Settings.
            </p>
          </div>
          <Link href="/marketing/settings" className="shrink-0">
            <Button variant="primary" size="sm">
              Open Integration Marketplace
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {statTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link key={tile.label} href={tile.href} className="group block">
              <SurfaceCard
                padding="md"
                className="h-full transition-colors group-hover:border-rule-strong"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-medium text-muted">{tile.label}</p>
                    <p className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em] text-ink tabular-nums">
                      <AnimatedNumber value={tile.value} prefix={tile.prefix || ""} />
                    </p>
                  </div>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-panel text-muted group-hover:text-accent">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2.5 text-[12px] text-muted">{tile.sub}</p>
              </SurfaceCard>
            </Link>
          );
        })}
      </div>

      {/* Operations Split + Channel Performance Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="Channel Delivery & Attribution"
            subtitle="Verified sent and delivered volume across channels"
            action={
              <Link href="/marketing/reports">
                <Button variant="ghost" size="sm">
                  Full Analytics
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            }
          />
          <div className="h-[260px] w-full p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--rule)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="Sent" fill="#e11d74" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Delivered" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader
            title="AI, Voice & Social Readiness"
            subtitle="Live execution workload across studios"
          />
          <div className="divide-y divide-rule">
            <div className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Bot className="h-4 w-4 text-accent" />
                <div>
                  <p className="text-[13px] font-medium text-ink">AI vs Human Conversations</p>
                  <p className="text-[11.5px] text-muted">
                    {overview.ai_handled_conversations} AI ·{" "}
                    {overview.human_handled_conversations} Human
                  </p>
                </div>
              </div>
              <Link href="/marketing/inbox">
                <Button variant="subtle" size="sm">
                  Inbox
                </Button>
              </Link>
            </div>
            <div className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <CalendarClock className="h-4 w-4 text-sky" />
                <div>
                  <p className="text-[13px] font-medium text-ink">Scheduled Social Posts</p>
                  <p className="text-[11.5px] text-muted">
                    {overview.scheduled_social_posts} approved/scheduled in calendar
                  </p>
                </div>
              </div>
              <Link href="/marketing/social">
                <Button variant="subtle" size="sm">
                  Studio
                </Button>
              </Link>
            </div>
            <div className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <PhoneCall className="h-4 w-4 text-emerald" />
                <div>
                  <p className="text-[13px] font-medium text-ink">AI Voice Call Log</p>
                  <p className="text-[11.5px] text-muted">
                    {overview.voice_calls_completed} completed / {overview.voice_calls_total} total calls
                  </p>
                </div>
              </div>
              <Link href="/marketing/voice">
                <Button variant="subtle" size="sm">
                  Voice
                </Button>
              </Link>
            </div>
            <div className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Sparkles className="h-4 w-4 text-amber" />
                <div>
                  <p className="text-[13px] font-medium text-ink">AI Marketing Copilot</p>
                  <p className="text-[11.5px] text-muted">
                    Tamil & English campaign drafting from real CRM data
                  </p>
                </div>
              </div>
              <Link href="/marketing/copilot">
                <Button variant="subtle" size="sm">
                  Launch
                </Button>
              </Link>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Customer Opportunity Radar */}
      {opportunities.length > 0 && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Customer Opportunity Radar"
            subtitle="Verified CRM & Inbox signals paired with clearly labeled AI revenue recommendations"
          />
          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2">
            {opportunities.map((opp) => (
              <div
                key={opp.id}
                className="flex flex-col justify-between gap-2.5 rounded-[12px] border border-rule bg-canvas p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14.5px] font-semibold text-ink">{opp.title}</span>
                    <StatusPill
                      status={opp.priority === "urgent" ? "failed" : "pending"}
                      label={opp.priority}
                    />
                  </div>
                  <p className="text-[13px] text-ink">{opp.verified_signal}</p>
                  <p className="text-[12.5px] text-muted">{opp.ai_recommendation}</p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12.5px] font-semibold tabular-nums text-accent">
                    Est. Potential: {formatInr(opp.estimated_potential_inr)}
                  </span>
                  <Link href={opp.target_href}>
                    <Button variant="secondary" size="sm">
                      {opp.action_label}
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* Live Marketing Activity Feed */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Live Marketing Activity & API Feed"
          subtitle="Recent webhook events, campaign runs, connection diagnostics, and workflow traces"
          action={
            <Link href="/marketing/logs">
              <Button variant="ghost" size="sm">
                Inspect All Logs
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          }
        />
        {overview.activity_feed.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={CheckCircle2}
              title="No marketing events recorded yet"
              description="Sync customers from Shopify Orders, create a campaign draft, or test an integration connection to populate verified audit logs here."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href="/marketing/audience">
                    <Button variant="primary" size="sm">
                      Sync CRM from Shopify
                    </Button>
                  </Link>
                  <Link href="/marketing/campaigns">
                    <Button variant="secondary" size="sm">
                      New Campaign
                    </Button>
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Endpoint</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Latency</th>
                  <th className="px-4 py-2.5">Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {overview.activity_feed.slice(0, 8).map((log) => (
                  <tr key={log.id} className="hover:bg-panel/40">
                    <td className="px-4 py-2.5 font-medium text-ink">
                      {log.provider}
                      <span className="ml-2 text-[11px] text-muted">{log.category}</span>
                    </td>
                    <td className="px-4 py-2.5 text-muted">{log.endpoint}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={log.status} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-muted">
                      {log.duration_ms} ms
                    </td>
                    <td className="px-4 py-2.5 text-muted">
                      {formatIstShort(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
