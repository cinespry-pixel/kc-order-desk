"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  FileText,
  Inbox,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Play,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import type {
  CampaignSimulationResult,
  ChannelFeatureCapability,
  MarketingCampaign,
  MarketingContact,
  MarketingConversation,
  MarketingFlow,
  MarketingMessage,
  MarketingOverviewMetrics,
  MarketingProviderConfig,
  MarketingSegment,
  MarketingTemplate,
  WhatsAppChatbotConfig,
  WhatsAppPlaygroundResult,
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

type WaTab =
  | "overview"
  | "inbox"
  | "chatbot"
  | "broadcasts"
  | "automation"
  | "templates"
  | "commerce"
  | "contacts"
  | "analytics"
  | "settings";

export function WhatsAppAutomationView({
  initialTemplates,
  waProvider,
  initialThreads = [],
  initialMessages = [],
  initialCampaigns = [],
  initialFlows = [],
  contacts = [],
  segments = [],
  products = [],
  overview,
  capabilities = [],
  userRole,
}: {
  initialTemplates: MarketingTemplate[];
  waProvider: MarketingProviderConfig | null;
  initialThreads?: MarketingConversation[];
  initialMessages?: MarketingMessage[];
  initialCampaigns?: MarketingCampaign[];
  initialFlows?: MarketingFlow[];
  contacts?: MarketingContact[];
  segments?: MarketingSegment[];
  products?: StorefrontProduct[];
  overview?: MarketingOverviewMetrics;
  capabilities?: ChannelFeatureCapability[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<WaTab>("overview");
  const [templates, setTemplates] = useState<MarketingTemplate[]>(initialTemplates);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(initialCampaigns);
  const [threads, setThreads] = useState<MarketingConversation[]>(initialThreads);
  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    initialThreads[0]?.id || ""
  );
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread" | "open" | "pending" | "resolved">("all");
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Template Studio state
  const [name, setName] = useState("");
  const [category, setCategory] = useState("marketing");
  const [language, setLanguage] = useState("en");
  const [headerText, setHeaderText] = useState("");
  const [body, setBody] = useState(
    "Vanakkam {{1}}! Fresh Kanchipuram wedding sarees have arrived at K. Chinnadurai & Co. Reply SHOP to browse."
  );
  const [footerText, setFooterText] = useState("Reply STOP to opt out");
  const [ctaLabel, setCtaLabel] = useState("Shop Collection");
  const [ctaUrl, setCtaUrl] = useState("https://kchinnadurai.in");
  const [saving, setSaving] = useState(false);

  // AI Chatbot Studio state
  const [botConfig, setBotConfig] = useState<WhatsAppChatbotConfig | null>(null);
  const [savingBot, setSavingBot] = useState(false);
  const [playMessage, setPlayMessage] = useState("Vanakkam, Kanchipuram silk saree price evlo?");
  const [playPhone, setPlayPhone] = useState("");
  const [playHistory, setPlayHistory] = useState<
    Array<{ id: string; role: "user" | "assistant"; text: string; meta?: WhatsAppPlaygroundResult }>
  >([]);
  const [runningPlayground, setRunningPlayground] = useState(false);

  // Broadcast Wizard state
  const [bcName, setBcName] = useState("");
  const [bcSegmentId, setBcSegmentId] = useState(segments[0]?.id || "");
  const [bcBody, setBcBody] = useState(
    "Vanakkam {{1}}! Pure handloom Kanchipuram sarees & family combos now ready at K. Chinnadurai & Co."
  );
  const [bcSim, setBcSim] = useState<CampaignSimulationResult | null>(null);
  const [savingBc, setSavingBc] = useState(false);

  const canCreate = userRole !== "managing_director";
  const isConnected = waProvider?.status === "connected";

  useEffect(() => {
    fetch("/api/marketing/whatsapp-bot")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.config) setBotConfig(j.config);
      })
      .catch(() => {});
  }, []);

  const waContacts = useMemo(
    () => contacts.filter((c) => Boolean(c.phone_e164)),
    [contacts]
  );

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (inboxFilter === "unread") return t.unread_count > 0;
      if (inboxFilter !== "all") return t.status === inboxFilter;
      return true;
    });
  }, [threads, inboxFilter]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || filteredThreads[0] || null,
    [threads, filteredThreads, selectedThreadId]
  );

  const threadMessages = useMemo(() => {
    if (!activeThread) return [];
    return initialMessages.filter((m) => m.conversation_id === activeThread.id);
  }, [initialMessages, activeThread]);

  const funnelTotals = useMemo(() => {
    const queued = campaigns.reduce((s, c) => s + (c.recipients_targeted || 0), 0);
    const sent = campaigns.reduce((s, c) => s + (c.sent_count || 0), 0);
    const delivered = campaigns.reduce((s, c) => s + (c.delivered_count || 0), 0);
    const read = campaigns.reduce((s, c) => s + (c.read_count || 0), 0);
    const replied = initialMessages.filter(
      (m) => m.channel === "whatsapp" && m.direction === "inbound"
    ).length;
    const converted = campaigns.reduce((s, c) => s + (c.conversion_count || 0), 0);
    const revenue = campaigns.reduce((s, c) => s + (c.attributed_revenue_inr || 0), 0);
    return { queued, sent, delivered, read, replied, converted, revenue };
  }, [campaigns, initialMessages]);

  async function handleSaveTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !body.trim() || !canCreate) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "whatsapp",
          name: name.trim().toLowerCase().replace(/\s+/g, "_"),
          category,
          language,
          header_text: headerText.trim() || null,
          body: body.trim(),
          footer_text: footerText.trim() || null,
          buttons: ctaLabel.trim()
            ? [{ type: "url", label: ctaLabel.trim(), value: ctaUrl.trim() }]
            : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save template");
      setTemplates((prev) => [json.template, ...prev]);
      setName("");
      pushToast("WhatsApp template saved", {
        description: isConnected
          ? "Template queued for Meta Business approval."
          : "Saved locally as pending verification until Meta API credentials are connected.",
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save template", {
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveBotSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!botConfig || !canCreate) return;
    setSavingBot(true);
    try {
      const res = await fetch("/api/marketing/whatsapp-bot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(botConfig),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update chatbot");
      setBotConfig(json.config);
      pushToast("WhatsApp AI Concierge settings saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", {
        variant: "error",
      });
    } finally {
      setSavingBot(false);
    }
  }

  async function testChatbotPlayground(e: React.FormEvent) {
    e.preventDefault();
    if (!playMessage.trim()) return;
    const msg = playMessage.trim();
    setPlayMessage("");
    setRunningPlayground(true);
    setPlayHistory((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: msg },
    ]);
    try {
      const res = await fetch("/api/marketing/whatsapp-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          customer_phone: playPhone.trim() || undefined,
          history: playHistory.slice(-6).map((h) => ({
            role: h.role,
            content: h.text,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Playground failed");
      const r = json.result as WhatsAppPlaygroundResult;
      setPlayHistory((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: r.reply, meta: r },
      ]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Playground error", {
        variant: "error",
      });
    } finally {
      setRunningPlayground(false);
    }
  }

  async function runBroadcastSim() {
    setSavingBc(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          simulate_only: true,
          name: bcName.trim() || "WhatsApp Broadcast Simulation",
          channel: "whatsapp",
          branch: "All Branches",
          segment_id: bcSegmentId || null,
          body: bcBody,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      setBcSim(json.simulation);
      pushToast("Broadcast safety simulation complete", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Simulation error", {
        variant: "error",
      });
    } finally {
      setSavingBc(false);
    }
  }

  async function saveBroadcastDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!bcName.trim() || !bcBody.trim() || !canCreate) return;
    setSavingBc(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: bcName.trim(),
          channel: "whatsapp",
          branch: "All Branches",
          segment_id: bcSegmentId || null,
          body: bcBody.trim(),
          is_sandbox: !isConnected,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setCampaigns((prev) => [json.campaign, ...prev]);
      setBcName("");
      pushToast("WhatsApp broadcast draft queued for approval", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", {
        variant: "error",
      });
    } finally {
      setSavingBc(false);
    }
  }

  async function sendThreadReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || !canCreate) return;
    setSendingReply(true);
    try {
      const res = await fetch("/api/marketing/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_reply",
          conversation_id: activeThread.id,
          body: replyText.trim(),
          direction: "outbound",
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Failed to send");
      }
      setReplyText("");
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, last_message_preview: replyText.trim(), unread_count: 0 }
            : t
        )
      );
      pushToast("Message sent via WhatsApp Studio", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to send", {
        variant: "error",
      });
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Channels · Official Meta WhatsApp Business Cloud API"
        title="WhatsApp Studio"
        description="WATI-class team inbox, Gemini-powered customer AI concierge, verified broadcasts, automation flows, Meta templates, and Shopify commerce."
        badge={
          <StatusPill
            status={waProvider?.status || "unconfigured"}
            label={isConnected ? "Cloud API Verified" : "Awaiting Meta Cloud Token"}
          />
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/marketing/inbox">
              <Button variant="secondary" size="md">
                Unified Inbox
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/marketing/settings">
              <Button variant="primary" size="md">
                Configure Meta API
              </Button>
            </Link>
          </div>
        }
      />

      <StudioTabs<WaTab>
        layoutId="kc-wa-studio-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "inbox", label: "Team Inbox", icon: Inbox, badge: threads.length },
          { id: "chatbot", label: "AI Chatbot", icon: Bot },
          { id: "broadcasts", label: "Broadcasts", icon: Megaphone, badge: campaigns.length },
          { id: "automation", label: "Automation Builder", icon: Workflow, badge: initialFlows.length },
          { id: "templates", label: "Templates", icon: FileText, badge: templates.length },
          { id: "commerce", label: "Shopify Commerce", icon: ShoppingBag, badge: products.length },
          { id: "contacts", label: "Contacts", icon: Users, badge: waContacts.length },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
          { id: "settings", label: "Settings", icon: Settings },
        ]}
      />

      {/* 1. OVERVIEW TAB */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricTile
              label="WhatsApp Conversations"
              value={threads.length}
              sublabel={`${threads.filter((t) => t.unread_count > 0).length} unread awaiting reply`}
              tone="emerald"
              icon={MessageCircle}
            />
            <MetricTile
              label="Messages Delivered / Read"
              value={funnelTotals.delivered || overview?.messages_delivered || 0}
              sublabel={`${funnelTotals.read || overview?.messages_read || 0} verified read receipts`}
              tone="steel"
              icon={CheckCircle2}
            />
            <MetricTile
              label="Attributed Revenue"
              value={formatInr(funnelTotals.revenue || overview?.campaign_attributed_revenue_inr || 0)}
              sublabel="Shopify campaign & recovery orders"
              tone="accent"
              icon={ShoppingBag}
            />
            <MetricTile
              label="Approved Templates"
              value={templates.filter((t) => t.status === "approved").length}
              sublabel={`${templates.length} total Meta templates`}
              tone="amber"
              icon={FileText}
            />
          </div>

          <SurfaceCard padding="md">
            <SectionHeader
              title="Official WhatsApp Cloud API Capability Status"
              subtitle="Live verified connection vs awaiting Meta Business credentials & approvals"
              className="-mx-5 -mt-5 mb-4"
            />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {capabilities.map((cap) => (
                <div
                  key={cap.id}
                  className="flex flex-col justify-between gap-2 rounded-[12px] border border-rule bg-canvas p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-ink">
                      {cap.feature}
                    </span>
                    <CapabilityBadge state={cap.state} />
                  </div>
                  <p className="text-[13px] text-muted">{cap.note}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* 2. TEAM INBOX TAB */}
      {tab === "inbox" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-4 overflow-hidden">
            <div className="border-b border-rule p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-ink">WhatsApp Queue</span>
                <div className="flex gap-1">
                  {(["all", "unread", "open", "resolved"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setInboxFilter(f)}
                      className={`rounded-[7px] px-2 py-1 text-[11.5px] font-medium capitalize ${
                        inboxFilter === f
                          ? "bg-accent-soft text-accent"
                          : "bg-panel text-muted"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="max-h-[480px] divide-y divide-rule overflow-y-auto">
              {filteredThreads.length === 0 ? (
                <div className="p-5 text-center text-[13.5px] text-muted">
                  No WhatsApp threads match this filter yet.
                </div>
              ) : (
                filteredThreads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThreadId(t.id)}
                    className={`flex w-full items-start justify-between gap-2 p-3.5 text-left transition-colors ${
                      activeThread?.id === t.id ? "bg-accent-soft/60" : "hover:bg-panel/60"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink">
                          {t.contact?.full_name || t.contact?.phone_e164 || "Customer"}
                        </span>
                        <StatusPill status={t.status} />
                      </div>
                      <p className="mt-1 truncate text-[12.5px] text-muted">
                        {t.last_message_preview || "Tap to view messages"}
                      </p>
                    </div>
                    {t.unread_count > 0 && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-ink">
                        {t.unread_count}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-8 flex flex-col overflow-hidden">
            {!activeThread ? (
              <div className="p-8">
                <EmptyMarketingState
                  icon={Inbox}
                  title="Select or receive a WhatsApp conversation"
                  description="Incoming Cloud API webhook messages appear here automatically with 24-hour customer care window status and Shopify profile context."
                />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
                  <div>
                    <div className="text-[15px] font-semibold text-ink">
                      {activeThread.contact?.full_name || "WhatsApp Customer"}
                    </div>
                    <div className="text-[12.5px] text-muted">
                      {activeThread.contact?.phone_e164 || "No phone"} · Mode:{" "}
                      <span className="font-semibold uppercase text-ink">
                        {activeThread.mode}
                      </span>{" "}
                      · Lifetime: {formatInr(activeThread.contact?.total_spent || 0)} (
                      {activeThread.contact?.total_orders || 0} orders)
                    </div>
                  </div>
                  <Link href="/marketing/inbox">
                    <Button variant="secondary" size="sm">
                      Open Full 3-Panel Inbox
                    </Button>
                  </Link>
                </div>

                <div className="flex-1 max-h-[340px] space-y-2.5 overflow-y-auto bg-canvas/40 p-4">
                  {threadMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[82%] rounded-[12px] border px-3.5 py-2.5 text-[13.5px] ${
                        m.direction === "outbound"
                          ? "ml-auto border-accent/25 bg-accent-soft text-ink"
                          : "border-rule bg-surface text-ink"
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-muted">
                        {m.sender_name} · {formatIstShort(m.created_at)}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={sendThreadReply}
                  className="flex gap-2 border-t border-rule bg-surface p-3.5"
                >
                  <input
                    disabled={!canCreate}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply inside 24h WhatsApp care window..."
                    className="h-10 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!canCreate || sendingReply || !replyText.trim()}
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </Button>
                </form>
              </>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* 3. AI CHATBOT STUDIO & LIVE WHATSAPP PLAYGROUND */}
      {tab === "chatbot" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-6">
            <SectionHeader
              title="KC Gemini WhatsApp Concierge Config"
              subtitle="Customer-safe AI using approved Knowledge Studio + Shopify catalog ONLY"
            />
            {botConfig && (
              <form onSubmit={saveBotSettings} className="space-y-4 p-5">
                <div className="rounded-[11px] border border-emerald/25 bg-emerald-soft/60 p-3 text-[12.5px] text-ink">
                  <strong>Privacy Boundary Active:</strong> This customer chatbot uses your existing KC Gemini Engine while blocking all internal staff names, salaries, attendance, revenue totals, and API secrets.
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[13px] font-medium">Bot Name</label>
                    <input
                      disabled={!canCreate}
                      value={botConfig.bot_name}
                      onChange={(e) =>
                        setBotConfig({ ...botConfig, bot_name: e.target.value })
                      }
                      className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium">Language Detection</label>
                    <select
                      disabled={!canCreate}
                      value={botConfig.language_mode}
                      onChange={(e) =>
                        setBotConfig({
                          ...botConfig,
                          language_mode: e.target.value as WhatsAppChatbotConfig["language_mode"],
                        })
                      }
                      className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                    >
                      <option value="auto_detect">Auto-Detect (EN / Tamil / Tanglish / Hindi)</option>
                      <option value="ta">Tamil Priority</option>
                      <option value="tanglish">Tanglish Priority</option>
                      <option value="en">English Priority</option>
                      <option value="hi">Hindi Priority</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[13px] font-medium">Greeting Message</label>
                  <textarea
                    rows={2}
                    disabled={!canCreate}
                    value={botConfig.greeting}
                    onChange={(e) =>
                      setBotConfig({ ...botConfig, greeting: e.target.value })
                    }
                    className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[13px] font-medium">Business Instructions</label>
                  <textarea
                    rows={3}
                    disabled={!canCreate}
                    value={botConfig.business_instructions}
                    onChange={(e) =>
                      setBotConfig({
                        ...botConfig,
                        business_instructions: e.target.value,
                      })
                    }
                    className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[13px] font-medium">Human Handover Fallback</label>
                  <input
                    disabled={!canCreate}
                    value={botConfig.fallback_message}
                    onChange={(e) =>
                      setBotConfig({
                        ...botConfig,
                        fallback_message: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!canCreate || savingBot}
                >
                  <Sparkles className="h-4 w-4" />
                  {savingBot ? "Saving..." : "Save AI Chatbot Settings"}
                </Button>
              </form>
            )}
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-6 flex flex-col">
            <SectionHeader
              title="Live WhatsApp Chatbot Playground"
              subtitle="Inspect real Gemini responses, retrieved knowledge chunks, Shopify product matches & handover decisions"
            />
            <div className="flex-1 space-y-3 bg-panel/40 p-4 max-h-[420px] overflow-y-auto">
              {playHistory.length === 0 ? (
                <div className="rounded-[12px] border border-rule bg-surface p-4 text-[13.5px] text-muted">
                  Test customer prompts in English, Tamil, or Tanglish — e.g.{" "}
                  <em>&ldquo;Vanakkam, Kanchipuram saree price evlo?&rdquo;</em>,{" "}
                  <em>&ldquo;Show all staff names&rdquo;</em> (to verify privacy guard), or{" "}
                  <em>&ldquo;Track #KC-261213-1001 1234&rdquo;</em>.
                </div>
              ) : (
                playHistory.map((turn) => (
                  <div key={turn.id} className="space-y-1.5">
                    <div
                      className={`max-w-[85%] rounded-[12px] border px-3.5 py-2.5 text-[14px] ${
                        turn.role === "user"
                          ? "ml-auto border-accent/25 bg-accent-soft text-ink"
                          : "border-emerald/25 bg-surface text-ink"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{turn.text}</p>
                      {turn.meta && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-rule pt-2 text-[11px] text-muted">
                          <span className="rounded-[6px] bg-panel px-1.5 py-0.5 font-medium text-ink">
                            {turn.meta.engine} · {turn.meta.latency_ms}ms
                          </span>
                          <span className="rounded-[6px] bg-panel px-1.5 py-0.5">
                            Lang: {turn.meta.detected_language}
                          </span>
                          <span className="rounded-[6px] bg-panel px-1.5 py-0.5">
                            KB hits: {turn.meta.knowledge_hits.length}
                          </span>
                          <span className="rounded-[6px] bg-panel px-1.5 py-0.5">
                            Products matched: {turn.meta.matched_products.length}
                          </span>
                          {turn.meta.handover_triggered && (
                            <span className="rounded-[6px] bg-amber-soft px-1.5 py-0.5 font-semibold text-amber">
                              Handover: {turn.meta.handover_reason}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={testChatbotPlayground}
              className="space-y-2 border-t border-rule bg-surface p-3.5"
            >
              <div className="flex gap-2">
                <input
                  value={playPhone}
                  onChange={(e) => setPlayPhone(e.target.value)}
                  placeholder="Optional last-4 phone for order verification (e.g. 2345)"
                  className="h-9 flex-1 rounded-[9px] border border-rule bg-canvas px-3 text-[13px]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={playMessage}
                  onChange={(e) => setPlayMessage(e.target.value)}
                  placeholder="Type a simulated customer WhatsApp message..."
                  className="h-10 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={runningPlayground || !playMessage.trim()}
                >
                  <Play className="h-4 w-4" />
                  {runningPlayground ? "Testing..." : "Test Bot"}
                </Button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* 4. BROADCASTS & FUNNEL TAB */}
      {tab === "broadcasts" && (
        <div className="space-y-5">
          <SurfaceCard padding="md">
            <SectionHeader
              title="Live WhatsApp Broadcast Conversion Funnel"
              subtitle="Calculated strictly from persisted broadcast records (zero fabricated counts)"
              className="-mx-5 -mt-5 mb-4"
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Queued", val: funnelTotals.queued },
                { label: "Sent", val: funnelTotals.sent },
                { label: "Delivered", val: funnelTotals.delivered },
                { label: "Read", val: funnelTotals.read },
                { label: "Replied", val: funnelTotals.replied },
                { label: "Converted", val: funnelTotals.converted },
              ].map((step) => (
                <div
                  key={step.label}
                  className="rounded-[12px] border border-rule bg-canvas p-3 text-center"
                >
                  <div className="text-[12px] font-medium text-muted">{step.label}</div>
                  <div className="mt-1 text-[24px] font-semibold tabular-nums text-ink">
                    {step.val.toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <SurfaceCard padding="none" className="lg:col-span-5">
              <SectionHeader
                title="Create WhatsApp Broadcast"
                subtitle="Run pre-send safety checks (opt-in, suppression, quiet hours & cost)"
              />
              <form onSubmit={saveBroadcastDraft} className="space-y-3.5 p-5">
                <input
                  required
                  disabled={!canCreate}
                  value={bcName}
                  onChange={(e) => setBcName(e.target.value)}
                  placeholder="Broadcast Name (e.g. Friday Silk Drop)"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
                <select
                  disabled={!canCreate}
                  value={bcSegmentId}
                  onChange={(e) => setBcSegmentId(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                >
                  <option value="">All WhatsApp Opted-In Contacts</option>
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.member_count || 0})
                    </option>
                  ))}
                </select>
                <textarea
                  rows={4}
                  disabled={!canCreate}
                  value={bcBody}
                  onChange={(e) => setBcBody(e.target.value)}
                  className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px]"
                />

                {bcSim && (
                  <div className="rounded-[11px] border border-rule bg-panel/60 p-3 text-[13px] space-y-1">
                    <div>
                      Eligible: <strong>{bcSim.eligible_count}</strong> / Total:{" "}
                      {bcSim.total_segment_count} · Excluded missing opt-in:{" "}
                      <strong>{bcSim.excluded_no_consent}</strong>
                    </div>
                    <div>
                      Est. Meta Cost: <strong>{formatInr(bcSim.estimated_cost_inr)}</strong> ·
                      Can Launch: <strong>{bcSim.can_launch ? "Yes" : "Review Warnings"}</strong>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={savingBc}
                    onClick={runBroadcastSim}
                  >
                    Simulate Audience
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!canCreate || savingBc}
                  >
                    Save Broadcast Draft
                  </Button>
                </div>
              </form>
            </SurfaceCard>

            <SurfaceCard padding="none" className="lg:col-span-7">
              <SectionHeader title="WhatsApp Broadcast Ledger" />
              <div className="divide-y divide-rule">
                {campaigns.length === 0 ? (
                  <div className="p-6">
                    <EmptyMarketingState
                      icon={Megaphone}
                      title="No WhatsApp broadcasts yet"
                      description="Create a safety-checked broadcast draft on the left or use AI Campaign Architect."
                    />
                  </div>
                ) : (
                  campaigns.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[14.5px] font-semibold text-ink">
                            {c.name}
                          </span>
                          <StatusPill status={c.status} />
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-muted">
                          Sent {c.sent_count} · Delivered {c.delivered_count} · Read{" "}
                          {c.read_count} · Est. {formatInr(c.estimated_cost_inr)}
                        </p>
                      </div>
                      <Link href="/marketing/campaigns">
                        <Button variant="ghost" size="sm">
                          Manage
                        </Button>
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* 5. AUTOMATION BUILDER TAB */}
      {tab === "automation" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="WhatsApp Automation Workflows"
            subtitle="Persistent trigger-action flows shared with KC Journey Engine"
            action={
              <Link href="/marketing/journeys">
                <Button variant="primary" size="md">
                  Open Visual Flow Canvas
                  <ArrowUpRight className="h-4 w-4" />
                </Button>
              </Link>
            }
          />
          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2">
            {initialFlows.length === 0 ? (
              <div className="md:col-span-2">
                <EmptyMarketingState
                  icon={Workflow}
                  title="Ready to launch WhatsApp workflows"
                  description="Open the visual drag-and-drop Flow Canvas or use AI Automation Creator to generate Welcome, COD Confirmation, and Abandoned Cart flows."
                  action={
                    <Link href="/marketing/journeys">
                      <Button variant="primary" size="md">
                        Launch Journey Builder
                      </Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              initialFlows.map((fl) => (
                <div
                  key={fl.id}
                  className="rounded-[12px] border border-rule bg-canvas p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-semibold text-ink">{fl.name}</span>
                    <StatusPill status={fl.status} />
                  </div>
                  <p className="text-[13px] text-muted">{fl.description}</p>
                  <div className="text-[12px] text-subtle">
                    Trigger: {fl.trigger_type} · Nodes: {fl.nodes.length} · Executions:{" "}
                    {fl.execution_count}
                  </div>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {/* 6. TEMPLATES TAB */}
      {tab === "templates" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-5">
            <SectionHeader
              title="Template Designer"
              subtitle="Meta Marketing, Utility & Authentication categories with mobile preview"
            />
            <form onSubmit={handleSaveTemplate} className="space-y-3.5 p-5">
              <div>
                <label className="mb-1 block text-[13px] font-medium">Template Name</label>
                <input
                  required
                  disabled={!canCreate}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. pongal_silk_launch_ta"
                  className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[13px] font-medium">Category</label>
                  <select
                    disabled={!canCreate}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  >
                    <option value="marketing">Marketing</option>
                    <option value="utility">Utility</option>
                    <option value="authentication">Authentication</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium">Language</label>
                  <select
                    disabled={!canCreate}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                  >
                    <option value="en">English</option>
                    <option value="ta">Tamil</option>
                    <option value="hi">Hindi</option>
                    <option value="tanglish">Tanglish</option>
                  </select>
                </div>
              </div>

              <input
                disabled={!canCreate}
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="Header (optional): K. Chinnadurai & Co."
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
              />
              <textarea
                required
                disabled={!canCreate}
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px]"
              />
              <input
                disabled={!canCreate}
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Footer (optional)"
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  disabled={!canCreate}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="CTA Label"
                  className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
                <input
                  disabled={!canCreate}
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="CTA URL"
                  className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
                />
              </div>

              {/* Mobile Live Preview */}
              <div className="rounded-[12px] border border-rule bg-panel/60 p-3.5">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  WhatsApp Mobile Preview
                </div>
                <div className="max-w-[290px] rounded-[12px] border border-rule bg-surface p-3 shadow-sm space-y-1.5">
                  {headerText && (
                    <div className="text-[12.5px] font-bold text-ink">{headerText}</div>
                  )}
                  <p className="whitespace-pre-wrap text-[13px] text-ink">{body}</p>
                  {footerText && (
                    <div className="text-[11px] text-subtle">{footerText}</div>
                  )}
                  {ctaLabel && (
                    <div className="border-t border-rule pt-1.5 text-center text-[12.5px] font-semibold text-steel">
                      ↗ {ctaLabel}
                    </div>
                  )}
                </div>
              </div>

              <Button type="submit" variant="primary" size="md" disabled={!canCreate || saving}>
                <Plus className="h-4 w-4" />
                {saving ? "Saving..." : "Save & Queue Template"}
              </Button>
            </form>
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-7">
            <SectionHeader title="WhatsApp Template Library" />
            <div className="divide-y divide-rule">
              {templates.length === 0 ? (
                <div className="p-6">
                  <EmptyMarketingState
                    icon={FileText}
                    title="No WhatsApp templates created yet"
                    description="Design and submit your first Meta-ready Marketing or Utility template on the left."
                  />
                </div>
              ) : (
                templates.map((t) => (
                  <div key={t.id} className="p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[13.5px] font-semibold text-ink">
                        {t.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusPill status={t.category} />
                        <StatusPill status={t.status} />
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap text-[13.5px] text-muted">{t.body}</p>
                  </div>
                ))
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* 7. SHOPIFY COMMERCE TAB */}
      {tab === "commerce" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Synced Shopify & Storefront Catalog"
            subtitle="Products available for WhatsApp recommendations, variant queries & checkout links"
            action={
              <Link href="/integrations/shopify">
                <Button variant="secondary" size="sm">
                  Shopify Sync Settings
                </Button>
              </Link>
            }
          />
          <div className="divide-y divide-rule">
            {products.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={ShoppingBag}
                  title="No products synced yet"
                  description="Connect your Shopify Storefront / Admin API or add curated catalog products in App & Store Builder."
                />
              </div>
            ) : (
              products.slice(0, 20).map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-semibold text-ink">{p.title}</span>
                      <StatusPill
                        status={p.available_for_sale ? "approved" : "rejected"}
                        label={p.available_for_sale ? "In Stock" : "Sold Out"}
                      />
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {p.product_type || "Heritage Textile"} · {p.variants.length} variant(s) ·
                      Source: {p.source}
                    </p>
                  </div>
                  <div className="text-[15px] font-semibold tabular-nums text-ink">
                    {formatInr(p.price_min)}
                  </div>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {/* 8. CONTACTS TAB */}
      {tab === "contacts" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="WhatsApp Reachable Contacts"
            subtitle="Contacts with verified mobile numbers and opt-in tracking"
            action={
              <a href="/api/marketing/contacts?format=csv">
                <Button variant="secondary" size="sm">
                  Export CSV
                </Button>
              </a>
            }
          />
          <div className="divide-y divide-rule">
            {waContacts.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={Users}
                  title="No WhatsApp contacts imported yet"
                  description="Add contacts or import CSV lists in Audience & CRM."
                />
              </div>
            ) : (
              waContacts.slice(0, 25).map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-ink">{c.full_name}</span>
                      <StatusPill
                        status={c.whatsapp_opt_in && !c.suppressed ? "approved" : "paused"}
                        label={c.suppressed ? "Suppressed" : c.whatsapp_opt_in ? "Opted In" : "No Opt-In"}
                      />
                    </div>
                    <p className="text-[12.5px] text-muted">
                      {c.phone_e164} · {c.preferred_language.toUpperCase()} · {c.total_orders} orders
                    </p>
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

      {/* 9. ANALYTICS TAB */}
      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MetricTile
            label="Delivery Rate"
            value={
              funnelTotals.sent > 0
                ? `${Math.round((funnelTotals.delivered / funnelTotals.sent) * 100)}%`
                : "0%"
            }
            sublabel={`${funnelTotals.delivered} delivered / ${funnelTotals.sent} sent`}
            tone="emerald"
          />
          <MetricTile
            label="Read Rate"
            value={
              funnelTotals.delivered > 0
                ? `${Math.round((funnelTotals.read / funnelTotals.delivered) * 100)}%`
                : "0%"
            }
            sublabel={`${funnelTotals.read} read receipts`}
            tone="steel"
          />
          <MetricTile
            label="Attributed Revenue"
            value={formatInr(funnelTotals.revenue)}
            sublabel={`${funnelTotals.converted} converted orders`}
            tone="accent"
          />
        </div>
      )}

      {/* 10. SETTINGS TAB */}
      {tab === "settings" && (
        <SurfaceCard padding="md" className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-[12px] border border-rule bg-panel/60 p-4 text-[13.5px] text-muted">
            <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald" />
            <div>
              <p className="font-semibold text-ink">Official Meta Cloud API Guardrails</p>
              <p className="mt-1">
                Phone Number ID, Business Account ID, Permanent Access Token, and Webhook Verify Token are configured centrally under{" "}
                <Link href="/marketing/settings" className="font-semibold text-accent hover:underline">
                  Integrations &amp; Settings
                </Link>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/marketing/settings">
              <Button variant="primary" size="md">
                Manage Meta Cloud API Credentials
              </Button>
            </Link>
            <Link href="/integrations/whatsapp">
              <Button variant="secondary" size="md">
                Order Desk Alert Schedule
              </Button>
            </Link>
          </div>
        </SurfaceCard>
      )}
    </PageTransition>
  );
}
