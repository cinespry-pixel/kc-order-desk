"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Bot,
  CheckCheck,
  Clock,
  Lock,
  Plus,
  Search,
  Send,
  StickyNote,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  MarketingChannel,
  MarketingContact,
  MarketingConversation,
  MarketingMessage,
  MarketingTemplate,
} from "@/lib/marketing/types";
import type { Profile, UserRole } from "@/lib/types";
import {
  Button,
  PageHeader,
  PageTransition,
  UserAvatar,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { cn } from "@/lib/utils";
import { ChannelBadge, EmptyMarketingState, StatusPill, formatInr, formatIstShort } from "./marketing-ui";

export function UnifiedInboxView({
  initialConversations,
  initialMessages,
  contacts,
  templates,
  teamMembers,
  currentUserId,
  userRole,
}: {
  initialConversations: MarketingConversation[];
  initialMessages: MarketingMessage[];
  contacts: MarketingContact[];
  templates: MarketingTemplate[];
  teamMembers: Profile[];
  currentUserId: string;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [conversations, setConversations] =
    useState<MarketingConversation[]>(initialConversations);
  const [messages, setMessages] = useState<MarketingMessage[]>(initialMessages);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialConversations[0]?.id || null
  );
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [composerMode, setComposerMode] = useState<"reply" | "note">("reply");
  const [draft, setDraft] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newContactId, setNewContactId] = useState(contacts[0]?.id || "");
  const [newChannel, setNewChannel] = useState<MarketingChannel>("whatsapp");
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const canMutate = userRole !== "managing_director";

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (channelFilter !== "all" && c.channel !== channelFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.contact?.full_name || ""} ${c.last_message_preview || ""} ${c.labels.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [conversations, channelFilter, statusFilter, search]);

  const activeThread =
    conversations.find((c) => c.id === selectedId) || filteredThreads[0] || null;

  const threadMessages = useMemo(
    () =>
      activeThread
        ? messages.filter((m) => m.conversation_id === activeThread.id)
        : [],
    [messages, activeThread]
  );

  async function refreshInbox() {
    const res = await fetch("/api/marketing/inbox");
    const json = await res.json();
    if (res.ok) {
      setConversations(json.conversations || []);
      setMessages(json.messages || []);
    }
  }

  async function selectThread(thread: MarketingConversation) {
    setSelectedId(thread.id);
    setMobileShowThread(true);
    try {
      await fetch("/api/marketing/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim_viewer", conversation_id: thread.id }),
      });
    } catch {
      // non-blocking presence claim
    }
  }

  async function handleSend() {
    if (!activeThread || !draft.trim() || !canMutate) return;
    setSending(true);
    try {
      const res = await fetch("/api/marketing/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: composerMode === "note" ? "add_note" : "send_reply",
          conversation_id: activeThread.id,
          body: draft.trim(),
          template_name: selectedTemplate || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send");
      setDraft("");
      setSelectedTemplate("");
      await refreshInbox();
      pushToast(composerMode === "note" ? "Internal note added" : "Reply logged & queued", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to send message", {
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  }

  async function mutateThread(payload: Record<string, unknown>) {
    if (!canMutate) return;
    try {
      const res = await fetch("/api/marketing/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      await refreshInbox();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", { variant: "error" });
    }
  }

  async function createNewThread() {
    if (!newContactId || !canMutate) return;
    setSending(true);
    try {
      const res = await fetch("/api/marketing/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_thread",
          contact_id: newContactId,
          channel: newChannel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not start thread");
      await refreshInbox();
      if (json.result?.id) {
        setSelectedId(json.result.id);
        setMobileShowThread(true);
      }
      setShowNewModal(false);
      pushToast("Conversation opened", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Omnichannel Support & Commerce"
        title="Unified Omnichannel Inbox"
        description="WhatsApp, Instagram, Email, SMS, and Voice transcripts with collision protection, SLA tracking, and CRM context."
        actions={
          canMutate ? (
            <Button variant="primary" size="md" onClick={() => setShowNewModal(true)}>
              <Plus className="h-4 w-4" />
              New Conversation
            </Button>
          ) : null
        }
      />

      <div className="grid min-h-[620px] grid-cols-1 overflow-hidden rounded-[16px] border border-rule bg-surface shadow-card lg:grid-cols-12">
        {/* LEFT PANEL — Conversations List */}
        <div
          className={cn(
            "flex flex-col border-b border-rule lg:col-span-3 lg:border-b-0 lg:border-r",
            mobileShowThread ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="space-y-2.5 border-b border-rule p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer or preview..."
                className="h-8.5 w-full rounded-[9px] border border-rule bg-panel/60 pl-8 pr-3 text-[12.5px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Channel filter"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-surface px-2 text-[12px] text-ink outline-none"
              >
                <option value="all">All Channels</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="voice">AI Voice</option>
              </select>
              <select
                aria-label="Status filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-surface px-2 text-[12px] text-ink outline-none"
              >
                <option value="all">All Queues</option>
                <option value="open">Open</option>
                <option value="pending">Pending Reply</option>
                <option value="resolved">Resolved</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex-1 divide-y divide-rule overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <div className="p-4">
                <EmptyMarketingState
                  icon={Users}
                  title="Inbox queue is empty"
                  description="Sync contacts from Shopify Orders or start a conversation with an existing contact."
                />
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = activeThread?.id === thread.id;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => selectThread(thread)}
                    className={cn(
                      "w-full px-3.5 py-3 text-left transition-colors hover:bg-panel/60",
                      isSelected && "bg-accent-soft/60"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          name={thread.contact?.full_name || "Customer"}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-ink">
                            {thread.contact?.full_name || "Unknown Contact"}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <ChannelBadge channel={thread.channel} compact />
                            <StatusPill status={thread.status} />
                          </div>
                        </div>
                      </div>
                      {thread.unread_count > 0 && (
                        <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">
                          {thread.unread_count}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-2 text-[12px] text-muted">
                      {thread.last_message_preview || "No messages yet"}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER PANEL — Live Timeline & Composer */}
        <div
          className={cn(
            "flex flex-col border-b border-rule lg:col-span-6 lg:border-b-0 lg:border-r",
            !mobileShowThread ? "hidden lg:flex" : "flex"
          )}
        >
          {!activeThread ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyMarketingState
                icon={CheckCheck}
                title="Select a conversation"
                description="Choose a thread from the left queue or start a new customer conversation to manage replies, AI mode, and internal notes."
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="lg:hidden"
                    onClick={() => setMobileShowThread(false)}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <UserAvatar name={activeThread.contact?.full_name || "KC"} size="md" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14px] font-semibold text-ink">
                        {activeThread.contact?.full_name || "Customer"}
                      </h2>
                      <ChannelBadge channel={activeThread.channel} />
                      {activeThread.active_viewer_id &&
                        activeThread.active_viewer_id !== currentUserId && (
                          <span className="inline-flex items-center gap-1 rounded-[7px] border border-amber/30 bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">
                            <Lock className="h-3 w-3" />
                            Viewing: {activeThread.active_viewer_name || "Teammate"}
                          </span>
                        )}
                    </div>
                    <p className="text-[11.5px] text-muted">
                      {activeThread.branch} · Mode: {activeThread.mode.toUpperCase()}
                      {activeThread.sla_due_at && (
                        <>
                          {" · "}
                          <Clock className="inline h-3 w-3" /> SLA:{" "}
                          {formatIstShort(activeThread.sla_due_at)}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {canMutate && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant={activeThread.mode === "ai" ? "primary" : "secondary"}
                      size="sm"
                      onClick={() =>
                        mutateThread({
                          action: "set_mode",
                          conversation_id: activeThread.id,
                          mode: activeThread.mode === "ai" ? "human" : "ai",
                        })
                      }
                    >
                      {activeThread.mode === "ai" ? (
                        <>
                          <Bot className="h-3.5 w-3.5" />
                          AI Active
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Human Mode
                        </>
                      )}
                    </Button>
                    <select
                      aria-label="Conversation status"
                      value={activeThread.status}
                      onChange={(e) =>
                        mutateThread({
                          action: "set_status",
                          conversation_id: activeThread.id,
                          status: e.target.value,
                        })
                      }
                      className="h-8 rounded-[8px] border border-rule bg-surface px-2 text-[12px] text-ink"
                    >
                      <option value="open">Open</option>
                      <option value="pending">Pending</option>
                      <option value="resolved">Resolved</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-canvas/40 p-4">
                {threadMessages.length === 0 ? (
                  <EmptyMarketingState
                    icon={StickyNote}
                    title="No messages in this thread yet"
                    description="Send an approved template, reply directly, or record an internal team note below."
                  />
                ) : (
                  threadMessages.map((msg) => {
                    const isNote = msg.direction === "internal_note";
                    const isOutbound = msg.direction === "outbound";
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "flex flex-col",
                          isNote
                            ? "items-center"
                            : isOutbound
                              ? "items-end"
                              : "items-start"
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[85%] rounded-[14px] border px-3.5 py-2.5 text-[13px]",
                            isNote
                              ? "w-full border-amber/30 bg-amber-soft/70 text-ink"
                              : isOutbound
                                ? "border-accent/20 bg-accent-soft text-ink"
                                : "border-rule bg-surface text-ink"
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-muted">
                            <span className="font-semibold">
                              {isNote ? `Internal Note · ${msg.sender_name}` : msg.sender_name}
                            </span>
                            <span>{formatIstShort(msg.created_at)}</span>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                          {!isNote && (
                            <div className="mt-1.5 flex items-center justify-end gap-2 text-[10.5px] text-muted">
                              <StatusPill status={msg.delivery_status} />
                              {msg.error_message && (
                                <span className="text-crimson">{msg.error_message}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {canMutate && (
                <div className="border-t border-rule bg-surface p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant={composerMode === "reply" ? "primary" : "subtle"}
                        size="sm"
                        onClick={() => setComposerMode("reply")}
                      >
                        Customer Reply
                      </Button>
                      <Button
                        variant={composerMode === "note" ? "primary" : "subtle"}
                        size="sm"
                        onClick={() => setComposerMode("note")}
                      >
                        <StickyNote className="h-3.5 w-3.5" />
                        Internal Note
                      </Button>
                    </div>
                    {composerMode === "reply" && templates.length > 0 && (
                      <select
                        aria-label="Insert approved template"
                        value={selectedTemplate}
                        onChange={(e) => {
                          const tplName = e.target.value;
                          setSelectedTemplate(tplName);
                          const found = templates.find((t) => t.name === tplName);
                          if (found) setDraft(found.body);
                        }}
                        className="h-8 rounded-[8px] border border-rule bg-panel px-2 text-[12px] text-ink"
                      >
                        <option value="">Insert template...</option>
                        {templates.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name} ({t.channel})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      placeholder={
                        composerMode === "note"
                          ? "Write a private note for KC Workspace team..."
                          : "Type reply (Enter to send, Shift+Enter for newline)..."
                      }
                      className="min-h-[44px] flex-1 resize-none rounded-[10px] border border-rule bg-panel/60 px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                    />
                    <Button
                      variant="primary"
                      size="md"
                      disabled={sending || !draft.trim()}
                      onClick={handleSend}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* RIGHT PANEL — Customer Profile & Assignment */}
        <div className="flex flex-col bg-panel/25 p-4 lg:col-span-3">
          {!activeThread?.contact ? (
            <p className="text-[12.5px] text-muted">
              Select a thread to inspect Shopify history, opt-in consent, and assignee ownership.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Customer Intelligence
                </p>
                <h3 className="mt-1 text-[15px] font-semibold text-ink">
                  {activeThread.contact.full_name}
                </h3>
                <p className="text-[12px] text-muted">
                  {activeThread.contact.phone_e164 || "No verified phone"} ·{" "}
                  {activeThread.contact.email || "No email"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[10px] border border-rule bg-surface p-2.5">
                  <p className="text-[11px] text-muted">Shopify Orders</p>
                  <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                    {activeThread.contact.total_orders}
                  </p>
                </div>
                <div className="rounded-[10px] border border-rule bg-surface p-2.5">
                  <p className="text-[11px] text-muted">Lifetime Spend</p>
                  <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                    {formatInr(activeThread.contact.total_spent)}
                  </p>
                </div>
              </div>

              {canMutate && (
                <div>
                  <label className="block text-[11.5px] font-medium text-muted">
                    Assigned Agent
                  </label>
                  <select
                    value={activeThread.assigned_to || ""}
                    onChange={(e) =>
                      mutateThread({
                        action: "assign",
                        conversation_id: activeThread.id,
                        assigned_to: e.target.value || null,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-surface px-2.5 text-[12.5px] text-ink"
                  >
                    <option value="">Unassigned</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <p className="text-[11.5px] font-medium text-muted">Channel Consent</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <StatusPill
                    status={activeThread.contact.whatsapp_opt_in ? "active" : "error"}
                    label={activeThread.contact.whatsapp_opt_in ? "WA Opt-In" : "WA No Opt-In"}
                  />
                  <StatusPill
                    status={activeThread.contact.email_opt_in ? "active" : "error"}
                    label={activeThread.contact.email_opt_in ? "Email Opt-In" : "Email No"}
                  />
                  <StatusPill
                    status={activeThread.contact.sms_opt_in ? "active" : "error"}
                    label={activeThread.contact.sms_opt_in ? "SMS Opt-In" : "SMS No"}
                  />
                </div>
              </div>

              <div>
                <p className="text-[11.5px] font-medium text-muted">Lifecycle & Language</p>
                <p className="mt-1 text-[12.5px] text-ink capitalize">
                  {activeThread.contact.lifecycle_stage.replace(/_/g, " ")} ·{" "}
                  {activeThread.contact.preferred_language.toUpperCase()} · Score{" "}
                  {activeThread.contact.lead_score}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New Conversation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[16px] border border-rule bg-surface p-5 shadow-elevated">
            <h3 className="text-[15px] font-semibold text-ink">Start Customer Conversation</h3>
            <p className="mt-1 text-[12.5px] text-muted">
              Select a verified CRM contact and preferred channel.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Contact</label>
                <select
                  value={newContactId}
                  onChange={(e) => setNewContactId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel px-3 text-[13px] text-ink"
                >
                  {contacts.length === 0 && (
                    <option value="">No CRM contacts yet — sync Shopify first</option>
                  )}
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.phone_e164 || c.email || "No identifier"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Channel</label>
                <select
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value as MarketingChannel)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel px-3 text-[13px] text-ink"
                >
                  <option value="whatsapp">WhatsApp Cloud API</option>
                  <option value="instagram">Instagram DM</option>
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowNewModal(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!newContactId || sending}
                onClick={createNewThread}
              >
                Open Thread
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
