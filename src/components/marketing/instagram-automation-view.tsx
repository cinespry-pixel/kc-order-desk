"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  Bug,
  Film,
  Inbox,
  Instagram,
  LayoutDashboard,
  Play,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import type {
  ChannelFeatureCapability,
  InstagramAutoRule,
  InstagramDebugLog,
  InstagramTriggerType,
  MarketingContact,
  MarketingConversation,
  MarketingFlow,
  MarketingProviderConfig,
  MarketingSocialPost,
} from "@/lib/marketing/types";
import type { StorefrontProduct, UserRole } from "@/lib/types";
import {
  Button,
  CapabilityBadge,
  MetricTile,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill, formatInr, formatIstShort } from "./marketing-ui";

type IgTab =
  | "overview"
  | "inbox"
  | "automations"
  | "flow_builder"
  | "ai_agent"
  | "posts"
  | "contacts"
  | "analytics"
  | "settings";

const IG_RECIPES: Array<{
  id: string;
  label: string;
  trigger: InstagramTriggerType;
  keywords: string;
  publicReply: string;
  dmReply: string;
}> = [
  {
    id: "price",
    label: "Comment PRICE → Product Details",
    trigger: "comment_keyword",
    keywords: "price, rate, cost, evlo",
    publicReply: "Vanakkam! Price & silk details sent directly to your DM ✨",
    dmReply:
      "Vanakkam! Here is the saree pricing & pure silk mark details from K. Chinnadurai & Co.: https://kchinnadurai.in",
  },
  {
    id: "link",
    label: "Comment LINK → Direct Product Link",
    trigger: "comment_keyword",
    keywords: "link, shop, url",
    publicReply: "Sent the direct shopping link to your DM!",
    dmReply: "Tap here to view & shop this exact saree: https://kchinnadurai.in/shop",
  },
  {
    id: "size",
    label: "Comment SIZE → Size & Blouse Chart",
    trigger: "comment_keyword",
    keywords: "size, length, blouse, measurements",
    publicReply: "Shared saree length & unstitched blouse dimensions in your DM!",
    dmReply:
      "Standard 6.2m length including 0.85m rich contrast blouse piece. Reply with your preferred custom tailoring query!",
  },
  {
    id: "order",
    label: "Comment ORDER → Checkout Assistance",
    trigger: "comment_keyword",
    keywords: "order, buy, cod, book",
    publicReply: "Order instructions sent in your DM!",
    dmReply:
      "Ready to order? Tap https://kchinnadurai.in/shop or share your mobile number here for assisted checkout.",
  },
  {
    id: "combo",
    label: "Family Combo Enquiry",
    trigger: "dm_keyword",
    keywords: "combo, family, wedding, matching",
    publicReply: "",
    dmReply:
      "Our signature K. Chinnadurai & Co. Family Combos include Dad Dhoti, Mom Silk Saree & Kids Sets. How many members are in your family?",
  },
  {
    id: "bulk",
    label: "Bulk & Wholesale Lead Capture",
    trigger: "dm_keyword",
    keywords: "bulk, wholesale, function, return gift",
    publicReply: "",
    dmReply:
      "We fulfill bulk wedding & corporate silk orders across India! Please reply with quantity & event date so our specialist team calls you.",
  },
  {
    id: "restock",
    label: "Restock Notification Opt-In",
    trigger: "dm_keyword",
    keywords: "restock, available, back in stock",
    publicReply: "",
    dmReply:
      "Share your WhatsApp number (+91...) and weave preference so we notify you first when this design comes off the Kanchipuram loom!",
  },
  {
    id: "festival",
    label: "Festival Campaign Welcome",
    trigger: "dm_first_message",
    keywords: "hi, hello, vanakkam, pongal, diwali",
    publicReply: "",
    dmReply:
      "Vanakkam from K. Chinnadurai & Co.! Explore festive silks & brassware curated just for you.",
  },
];

export function InstagramAutomationView({
  initialRules,
  initialLogs,
  igProvider,
  initialThreads = [],
  initialFlows = [],
  contacts = [],
  socialPosts = [],
  products = [],
  capabilities = [],
  userRole,
}: {
  initialRules: InstagramAutoRule[];
  initialLogs: InstagramDebugLog[];
  igProvider: MarketingProviderConfig | null;
  initialThreads?: MarketingConversation[];
  initialFlows?: MarketingFlow[];
  contacts?: MarketingContact[];
  socialPosts?: MarketingSocialPost[];
  products?: StorefrontProduct[];
  capabilities?: ChannelFeatureCapability[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<IgTab>("automations");
  const [rules, setRules] = useState<InstagramAutoRule[]>(initialRules);
  const [logs, setLogs] = useState<InstagramDebugLog[]>(initialLogs);

  const [ruleName, setRuleName] = useState("");
  const [triggerType, setTriggerType] =
    useState<InstagramTriggerType>("comment_keyword");
  const [keywordsText, setKeywordsText] = useState("price, link, saree");
  const [publicReply, setPublicReply] = useState(
    "Check your DM! Sent full collection link & price details."
  );
  const [dmReply, setDmReply] = useState(
    "Vanakkam! Here is our latest Kanchipuram Silk collection from K. Chinnadurai & Co: https://kchinnadurai.in"
  );
  const [workingHours, setWorkingHours] = useState(false);
  const [priority, setPriority] = useState(10);
  const [savingRule, setSavingRule] = useState(false);

  // Event Debugger State
  const [simHandle, setSimHandle] = useState("priya_chennai");
  const [simTrigger, setSimTrigger] =
    useState<InstagramTriggerType>("comment_keyword");
  const [simText, setSimText] = useState("Price please! Love this silk saree");
  const [simulating, setSimulating] = useState(false);

  // Flow mobile preview state
  const [previewUserMsg, setPreviewUserMsg] = useState("PRICE");
  const [previewQuickReplies, setPreviewQuickReplies] = useState<string[]>([
    "Saree sizes",
    "Family combo price",
    "Talk to specialist",
  ]);

  const canManage =
    userRole === "team_lead" ||
    userRole === "ecommerce_manager" ||
    userRole === "creative_staff";

  const igContacts = useMemo(
    () => contacts.filter((c) => Boolean(c.instagram_handle)),
    [contacts]
  );

  function applyRecipe(recipe: (typeof IG_RECIPES)[number]) {
    setRuleName(recipe.label);
    setTriggerType(recipe.trigger);
    setKeywordsText(recipe.keywords);
    setPublicReply(recipe.publicReply);
    setDmReply(recipe.dmReply);
    pushToast(`Loaded recipe: ${recipe.label}`, { variant: "info" });
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim() || !dmReply.trim() || !canManage) return;
    setSavingRule(true);
    try {
      const keywords = keywordsText
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await fetch("/api/marketing/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ruleName.trim(),
          account_handle: String(igProvider?.config?.account_handle || ""),
          trigger_type: triggerType,
          keywords,
          match_mode: triggerType === "any_comment" ? "any" : "contains",
          public_reply_text: publicReply.trim() || null,
          dm_reply_text: dmReply.trim(),
          ai_enabled: true,
          languages: ["en", "ta", "tanglish"],
          working_hours_enabled: workingHours,
          priority: Number(priority) || 10,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save rule");
      setRules((prev) => [json.rule, ...prev]);
      setRuleName("");
      pushToast("Instagram Auto DM rule saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save rule", {
        variant: "error",
      });
    } finally {
      setSavingRule(false);
    }
  }

  async function runDebugger() {
    if (!simText.trim() || !canManage) return;
    setSimulating(true);
    try {
      const res = await fetch("/api/marketing/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "debug_simulate",
          sender_handle: simHandle.trim() || "visitor",
          trigger_type: simTrigger,
          incoming_text: simText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Debugger failed");
      setLogs((prev) => [json.log, ...prev]);
      pushToast(
        json.log?.rule_name
          ? `Matched rule "${json.log.rule_name}" in ${json.log.execution_ms}ms`
          : "Trace logged cleanly",
        { variant: json.log?.rule_name ? "success" : "info" }
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Debugger failed", {
        variant: "error",
      });
    } finally {
      setSimulating(false);
    }
  }

  async function toggleRule(rule: InstagramAutoRule) {
    if (!canManage) return;
    const res = await fetch("/api/marketing/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: rule.id,
        name: rule.name,
        account_handle: rule.account_handle,
        trigger_type: rule.trigger_type,
        keywords: rule.keywords,
        match_mode: rule.match_mode,
        public_reply_text: rule.public_reply_text,
        dm_reply_text: rule.dm_reply_text,
        ai_enabled: rule.ai_enabled,
        languages: rule.languages,
        working_hours_enabled: rule.working_hours_enabled,
        priority: rule.priority,
        is_active: !rule.is_active,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setRules((prev) => prev.map((r) => (r.id === rule.id ? json.rule : r)));
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Channels · Official Meta Instagram Graph API"
        title="Instagram Studio"
        description="ManyChat-class Reel comment-to-DM automations, Tamil/Tanglish DM AI concierge, live mobile flow preview, and payload debugger."
        badge={
          <StatusPill
            status={igProvider?.status || "unconfigured"}
            label={
              igProvider?.status === "connected"
                ? "IG Graph Connected"
                : "Awaiting IG Graph OAuth"
            }
          />
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/marketing/journeys">
              <Button variant="secondary" size="md">
                Full Visual Canvas
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/marketing/settings">
              <Button variant="primary" size="md">
                Configure IG Graph API
              </Button>
            </Link>
          </div>
        }
      />

      <StudioTabs<IgTab>
        layoutId="kc-ig-studio-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "automations", label: "Automations & Debugger", icon: Zap, badge: rules.length },
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "inbox", label: "Live Inbox", icon: Inbox, badge: initialThreads.length },
          { id: "flow_builder", label: "Flow Builder", icon: Workflow, badge: initialFlows.length },
          { id: "ai_agent", label: "AI Agent", icon: Bot },
          { id: "posts", label: "Posts & Reels", icon: Film, badge: socialPosts.length },
          { id: "contacts", label: "Contacts", icon: Users, badge: igContacts.length },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
          { id: "settings", label: "Settings", icon: Settings },
        ]}
      />

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricTile
              label="Active Auto-DM Rules"
              value={rules.filter((r) => r.is_active).length}
              sublabel={`${rules.length} total configured triggers`}
              tone="accent"
              icon={Instagram}
            />
            <MetricTile
              label="Total Triggers Fired"
              value={rules.reduce((s, r) => s + (r.trigger_count || 0), 0)}
              sublabel="Real recorded keyword/event matches"
              tone="emerald"
              icon={Zap}
            />
            <MetricTile
              label="Instagram DM Threads"
              value={initialThreads.length}
              sublabel={`${initialThreads.filter((t) => t.unread_count > 0).length} unread`}
              tone="steel"
              icon={Inbox}
            />
            <MetricTile
              label="Debug Trace Logs"
              value={logs.length}
              sublabel={`${logs.filter((l) => l.status === "success").length} ok · ${
                logs.filter((l) => l.status === "failed").length
              } failed`}
              tone="amber"
              icon={Bug}
            />
          </div>

          <SurfaceCard padding="md">
            <SectionHeader
              title="Instagram Graph API Capability Matrix"
              subtitle="Strict official API compliance — prohibited patterns are blocked cleanly"
              className="-mx-5 -mt-5 mb-4"
            />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {capabilities.map((cap) => (
                <div
                  key={cap.id}
                  className="flex flex-col gap-2 rounded-[12px] border border-rule bg-canvas p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-ink">{cap.feature}</span>
                    <CapabilityBadge state={cap.state} />
                  </div>
                  <p className="text-[13px] text-muted">{cap.note}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* LIVE INBOX */}
      {tab === "inbox" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Instagram Live DM Conversations"
            action={
              <Link href="/marketing/inbox">
                <Button variant="primary" size="sm">
                  Open 3-Panel Unified Inbox
                </Button>
              </Link>
            }
          />
          <div className="divide-y divide-rule">
            {initialThreads.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={Inbox}
                  title="No Instagram DM threads yet"
                  description="Connected Instagram Graph webhook replies & comment-to-DM handoffs appear here."
                />
              </div>
            ) : (
              initialThreads.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-semibold text-ink">
                        @{t.contact?.instagram_handle || t.contact?.full_name || "ig_user"}
                      </span>
                      <StatusPill status={t.status} />
                    </div>
                    <p className="text-[13px] text-muted">
                      {t.last_message_preview || "Open thread in Unified Inbox"}
                    </p>
                  </div>
                  <Link href="/marketing/inbox">
                    <Button variant="secondary" size="sm">
                      Reply
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {/* AUTOMATIONS & DEBUGGER */}
      {tab === "automations" && (
        <div className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[13px] text-muted">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
            <p>
              <strong className="text-ink">Official Meta Graph API Policy:</strong>{" "}
              Comment-to-DM, Reel comments, keyword DMs, and Story replies are supported ONLY where Meta permissions are granted (`instagram_manage_comments`, `instagram_manage_messages`). Cold DM blasts and follow-to-DM gating are strictly blocked.
            </p>
          </div>

          {/* 8 Ready-to-use Recipes */}
          <SurfaceCard padding="md" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-ink">
                One-Click KC Textile Automation Recipes
              </span>
              <span className="text-[12px] text-muted">Loads into Rule Creator below</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {IG_RECIPES.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => applyRecipe(rec)}
                  className="inline-flex items-center gap-1.5 rounded-[9px] border border-rule bg-canvas px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  {rec.label}
                </button>
              ))}
            </div>
          </SurfaceCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Create Auto DM Rule */}
            <SurfaceCard padding="none" className="lg:col-span-5">
              <SectionHeader
                title="Create Comment-to-DM Rule"
                subtitle="Tamil, English & Tanglish keyword matching"
              />
              <form onSubmit={handleSaveRule} className="space-y-3.5 p-5">
                <input
                  required
                  disabled={!canManage}
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Reel Price & Link Auto DM"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    disabled={!canManage}
                    value={triggerType}
                    onChange={(e) =>
                      setTriggerType(e.target.value as InstagramTriggerType)
                    }
                    className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  >
                    <option value="comment_keyword">Reel / Post Comment Keyword</option>
                    <option value="any_comment">Any Comment on Reel</option>
                    <option value="dm_keyword">DM Keyword Trigger</option>
                    <option value="story_reply">Story Reply Trigger</option>
                    <option value="story_mention">Story Mention Trigger</option>
                    <option value="dm_first_message">First DM Welcome</option>
                  </select>
                  <input
                    type="number"
                    disabled={!canManage}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    placeholder="Priority"
                    className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  />
                </div>
                {triggerType !== "any_comment" && (
                  <input
                    disabled={!canManage}
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="Keywords (comma separated): price, link, size, order"
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  />
                )}
                <input
                  disabled={!canManage}
                  value={publicReply}
                  onChange={(e) => setPublicReply(e.target.value)}
                  placeholder="Public comment reply (optional)"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
                <textarea
                  required
                  disabled={!canManage}
                  rows={3}
                  value={dmReply}
                  onChange={(e) => setDmReply(e.target.value)}
                  placeholder="Automated DM reply (supports Tamil & Tanglish)"
                  className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px]"
                />
                <label className="flex items-center gap-2 text-[13.5px] text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={workingHours}
                    onChange={(e) => setWorkingHours(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Only run during IST working hours
                </label>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!canManage || savingRule}
                >
                  <Plus className="h-4 w-4" />
                  {savingRule ? "Saving..." : "Save Rule"}
                </Button>
              </form>
            </SurfaceCard>

            {/* Rules List + Event Debugger */}
            <div className="space-y-5 lg:col-span-7">
              <SurfaceCard padding="none">
                <SectionHeader
                  title="Active Automation Rules"
                  subtitle={`${rules.filter((r) => r.is_active).length} active · ${rules.length} total`}
                />
                <div className="divide-y divide-rule">
                  {rules.length === 0 ? (
                    <div className="p-6">
                      <EmptyMarketingState
                        icon={Instagram}
                        title="No Instagram automations configured"
                        description="Pick a one-click KC recipe above or create a Comment-to-DM rule."
                      />
                    </div>
                  ) : (
                    rules.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14.5px] font-semibold text-ink">{r.name}</span>
                            <StatusPill status={r.is_active ? "active" : "paused"} />
                            <span className="text-[12px] text-subtle">
                              {r.trigger_type} · Fired {r.trigger_count}×
                            </span>
                          </div>
                          {r.keywords.length > 0 && (
                            <p className="text-[12.5px] text-muted">
                              Keywords: {r.keywords.join(", ")}
                            </p>
                          )}
                          <p className="text-[13px] text-ink">{r.dm_reply_text}</p>
                        </div>
                        {canManage && (
                          <Button variant="secondary" size="sm" onClick={() => toggleRule(r)}>
                            {r.is_active ? "Pause" : "Activate"}
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard padding="none">
                <SectionHeader
                  title="Automation Event Debugger"
                  subtitle="Inspect incoming webhook match, executed rule & safe sandbox trace"
                />
                <div className="space-y-3 p-5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={simHandle}
                      onChange={(e) => setSimHandle(e.target.value)}
                      placeholder="IG handle"
                      className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                    />
                    <select
                      value={simTrigger}
                      onChange={(e) =>
                        setSimTrigger(e.target.value as InstagramTriggerType)
                      }
                      className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                    >
                      <option value="comment_keyword">Comment</option>
                      <option value="dm_keyword">DM</option>
                      <option value="story_reply">Story Reply</option>
                    </select>
                    <Button
                      variant="primary"
                      size="md"
                      disabled={!canManage || simulating}
                      onClick={runDebugger}
                    >
                      <Play className="h-4 w-4" />
                      Run Event Trace
                    </Button>
                  </div>
                  <input
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    placeholder="Incoming comment or DM payload"
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  />

                  <div className="divide-y divide-rule rounded-[12px] border border-rule">
                    {logs.length === 0 ? (
                      <div className="p-4 text-[13px] text-muted flex items-center gap-2">
                        <Bug className="h-4 w-4" />
                        Run a simulated comment/DM trace to inspect matching & API latency.
                      </div>
                    ) : (
                      logs.slice(0, 8).map((l) => (
                        <div key={l.id} className="p-3 text-[12.5px] space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-ink">
                              @{l.sender_handle} · {l.trigger_type} ({l.execution_ms}ms)
                            </span>
                            <StatusPill status={l.status} />
                          </div>
                          <p className="text-muted">Payload: &ldquo;{l.incoming_text}&rdquo;</p>
                          <p className="text-emerald">
                            Rule: {l.rule_name || "None"} · Keyword:{" "}
                            {l.matched_keyword || "—"} → {l.executed_action}
                          </p>
                          {l.error_reason && (
                            <p className="text-crimson">Note: {l.error_reason}</p>
                          )}
                          <p className="text-[11px] text-subtle">{formatIstShort(l.created_at)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </SurfaceCard>
            </div>
          </div>
        </div>
      )}

      {/* FLOW BUILDER + LIVE MOBILE IG CONVERSATION PREVIEW */}
      {tab === "flow_builder" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SurfaceCard padding="md" className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-semibold text-ink">
                  ManyChat-Style Interactive Flow Preview
                </h2>
                <p className="text-[13px] text-muted">
                  Click a node or open the infinite drag-and-drop canvas for multi-step editing, zoom &amp; A/B splits.
                </p>
              </div>
              <Link href="/marketing/journeys">
                <Button variant="primary" size="md">
                  Open Visual Canvas
                </Button>
              </Link>
            </div>
            <div className="space-y-3">
              {[
                {
                  step: "1. Trigger",
                  title: "Comment Keyword on Reel (PRICE / LINK)",
                  desc: "Fires public reply & initiates private Instagram DM window.",
                },
                {
                  step: "2. Message + Product",
                  title: "Send Kanchipuram Silk Card & Quick Replies",
                  desc: "Includes shop link + quick reply chips for Size / Combo / Human Specialist.",
                },
                {
                  step: "3. Branch",
                  title: "Gemini Intent Classification -> Human Handover",
                  desc: "If customer asks bulk quote or custom blouse size, assign to sales team.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-[12px] border border-rule bg-canvas p-3.5"
                >
                  <div className="text-[11.5px] font-semibold uppercase tracking-wide text-accent">
                    {s.step}
                  </div>
                  <div className="mt-0.5 text-[14.5px] font-semibold text-ink">{s.title}</div>
                  <p className="text-[13px] text-muted">{s.desc}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="md" className="lg:col-span-5">
            <div className="mb-3 text-[14px] font-semibold text-ink">
              Live Mobile Instagram DM Preview
            </div>
            <div className="mx-auto max-w-[300px] rounded-[24px] border-2 border-rule-strong bg-canvas p-3.5 shadow-card space-y-3">
              <div className="flex items-center justify-between border-b border-rule pb-2 text-[12px] font-semibold text-ink">
                <span>@k.chinnaduraico</span>
                <span className="text-emerald">Active</span>
              </div>
              <div className="ml-auto max-w-[80%] rounded-[14px] bg-accent px-3 py-2 text-[13px] text-accent-ink">
                {previewUserMsg}
              </div>
              <div className="max-w-[88%] rounded-[14px] border border-rule bg-surface p-3 text-[13px] text-ink">
                {dmReply}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previewQuickReplies.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => {
                      setPreviewUserMsg(qr);
                      setPreviewQuickReplies(["Share order status", "View catalog"]);
                    }}
                    className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent"
                  >
                    {qr}
                  </button>
                ))}
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* AI AGENT */}
      {tab === "ai_agent" && (
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader
            title="Instagram Gemini AI Concierge"
            subtitle="Shares your KC Gemini Engine, approved Company Knowledge & synced Shopify products"
            className="-mx-5 -mt-5 mb-2"
            action={
              <Link href="/marketing/whatsapp">
                <Button variant="secondary" size="sm">
                  Test Customer AI Playground
                </Button>
              </Link>
            }
          />
          <p className="text-[14px] text-muted">
            Supports automatic Tamil, English, Hindi &amp; Tanglish detection, negative sentiment escalation, and product link recommendations across Instagram DMs. Synced storefront catalog currently exposes{" "}
            <strong className="text-ink">{products.length} products</strong>.
          </p>
        </SurfaceCard>
      )}

      {/* POSTS & REELS */}
      {tab === "posts" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Instagram Posts & Reels Eligible for Comment Automation"
            action={
              <Link href="/marketing/social">
                <Button variant="secondary" size="sm">
                  Open Social Studio
                </Button>
              </Link>
            }
          />
          <div className="divide-y divide-rule">
            {socialPosts.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={Film}
                  title="No Instagram posts or reels scheduled yet"
                  description="Plan Instagram Reels & Carousels in Social Media Studio to bind keyword automations directly to them."
                />
              </div>
            ) : (
              socialPosts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-semibold text-ink">{p.title}</span>
                      <StatusPill status={p.stage} />
                    </div>
                    <p className="text-[12.5px] text-muted">{p.caption || "No caption yet"}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setRuleName(`Reel DM: ${p.title}`);
                      setTab("automations");
                    }}
                  >
                    Attach Auto-DM
                  </Button>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {/* CONTACTS */}
      {tab === "contacts" && (
        <SurfaceCard padding="none">
          <SectionHeader title="Instagram Handles in Audience CRM" />
          <div className="divide-y divide-rule">
            {igContacts.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={Users}
                  title="No Instagram contacts captured yet"
                  description="Leads captured via Reel comments and Instagram DMs appear here automatically."
                />
              </div>
            ) : (
              igContacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <div className="text-[14px] font-semibold text-ink">
                      {c.full_name} (@{c.instagram_handle})
                    </div>
                    <div className="text-[12.5px] text-muted">
                      Stage: {c.lifecycle_stage} · {c.total_orders} orders
                    </div>
                  </div>
                  <div className="text-[14px] font-semibold tabular-nums text-ink">
                    {formatInr(c.total_spent)}
                  </div>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {/* ANALYTICS */}
      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MetricTile
            label="Matched Automation Events"
            value={logs.filter((l) => Boolean(l.rule_name || l.rule_id)).length}
            sublabel={`Out of ${logs.length} total traces`}
            tone="emerald"
          />
          <MetricTile
            label="Active Keyword Rules"
            value={rules.filter((r) => r.is_active).length}
            sublabel="Sorted by priority"
            tone="accent"
          />
          <MetricTile
            label="Average Match Latency"
            value={
              logs.length > 0
                ? `${Math.round(logs.reduce((s, l) => s + l.execution_ms, 0) / logs.length)}ms`
                : "0ms"
            }
            sublabel="Rule engine evaluation speed"
            tone="steel"
          />
        </div>
      )}

      {/* SETTINGS */}
      {tab === "settings" && (
        <SurfaceCard padding="md" className="space-y-3">
          <div className="text-[15px] font-semibold text-ink">
            Instagram Graph API Permissions &amp; OAuth Connection
          </div>
          <p className="text-[13.5px] text-muted">
            Connect your Instagram Professional account ID, Page Access Token, and Webhook subscription in Integrations &amp; Settings.
          </p>
          <Link href="/marketing/settings">
            <Button variant="primary" size="md">
              Open Integrations &amp; Settings
            </Button>
          </Link>
        </SurfaceCard>
      )}
    </PageTransition>
  );
}
