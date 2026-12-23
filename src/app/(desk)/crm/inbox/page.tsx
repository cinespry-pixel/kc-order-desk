"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Lock,
  MessageSquare,
  Phone,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Truck,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { KC_COMPANY_KB } from "@/lib/crm-knowledge";
import type {
  CrmChannel,
  CrmConversation,
  CrmConversationLock,
  CrmConversationStatus,
} from "@/lib/crm-store";

interface MatchedOrder {
  id: string;
  shopify_order_number: string;
  total_amount: number;
  paid_amount?: number;
  outstanding_amount?: number;
  shopify_payment_status: string;
  shopify_fulfillment_status: string;
  tracking_number: string | null;
}

const CHANNEL_LABELS: Record<CrmChannel, string> = {
  whatsapp: "WhatsApp",
  instagram_dm: "Instagram DM",
  instagram_comment: "IG Comment",
  gmail: "Gmail",
  sms: "SMS",
  phone: "Phone",
  youtube_comment: "YouTube",
};

const STATUS_BADGE: Record<CrmConversationStatus, string> = {
  new: "bg-sky-50 text-sky-700 border-sky-200",
  awaiting_customer: "bg-amber-50 text-amber-800 border-amber-200",
  needs_attention: "bg-rose-50 text-rose-700 border-rose-200",
  follow_up: "bg-violet-50 text-violet-700 border-violet-200",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function UnifiedCrmInboxPage() {
  const { pushToast } = useToast();
  const [conversations, setConversations] = useState<
    Array<CrmConversation & { lock: CrmConversationLock | null }>
  >([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [channels, setChannels] = useState<
    Array<{ channel: CrmChannel; label: string; connected: boolean; status_label: string }>
  >([]);
  const [channelFilter, setChannelFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<CrmConversation | null>(null);
  const [activeLock, setActiveLock] = useState<CrmConversationLock | null>(null);
  const [matchedOrders, setMatchedOrders] = useState<MatchedOrder[]>([]);
  const [replyText, setReplyText] = useState("");
  const [isNoteMode, setIsNoteMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiWarning, setAiWarning] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    const qs = new URLSearchParams();
    if (channelFilter) qs.set("channel", channelFilter);
    if (statusFilter) qs.set("status", statusFilter);
    if (search.trim()) qs.set("search", search.trim());
    const res = await fetch(`/api/crm/conversations?${qs.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setConversations(d.items || []);
      setCounts(d.counts || {});
      setChannels(d.channels || []);
    }
  }, [channelFilter, statusFilter, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function openThread(id: string) {
    setSelectedId(id);
    setAiWarning(null);
    const res = await fetch(`/api/crm/conversations/${id}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setActiveConv(d.conversation);
      setActiveLock(d.lock);
      setMatchedOrders(d.matched_orders || []);
    }
  }

  async function askAiAssist() {
    if (!activeConv) return;
    setAiLoading(true);
    setAiWarning(null);
    try {
      const res = await fetch(`/api/crm/conversations/${activeConv.id}/ai-assist`, {
        method: "POST",
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "AI assist failed");
      setReplyText(d.suggestion.suggested_reply);
      if (d.suggestion.requires_human_approval) {
        setAiWarning(
          d.suggestion.approval_reason || "Human approval required before sending."
        );
      }
      pushToast(`AI reply drafted (${d.suggestion.provider})`, { variant: "info" });
    } catch (err) {
      pushToast("AI draft failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setAiLoading(false);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !replyText.trim()) return;
    setSending(true);
    try {
      // Acquire temporary reply lock before mutating
      const lockRes = await fetch(`/api/crm/conversations/${activeConv.id}/lock`, {
        method: "POST",
      });
      if (lockRes.status === 423) {
        const ld = await lockRes.json().catch(() => ({}));
        throw new Error(ld.error || "Locked by another staff member.");
      }

      const res = await fetch(`/api/crm/conversations/${activeConv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isNoteMode ? "note" : "reply",
          text: replyText.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Send failed");

      setActiveConv(d.conversation);
      setReplyText("");
      setAiWarning(null);
      await fetch(`/api/crm/conversations/${activeConv.id}/lock`, {
        method: "DELETE",
      }).catch(() => {});
      loadList();
      pushToast(isNoteMode ? "Internal note added" : "Reply saved to thread", {
        variant: "success",
      });
    } catch (err) {
      pushToast("Blocked", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(next: CrmConversationStatus) {
    if (!activeConv) return;
    const res = await fetch(`/api/crm/conversations/${activeConv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "meta", status: next }),
    });
    if (res.ok) {
      const d = await res.json();
      setActiveConv(d.conversation);
      loadList();
    }
  }

  return (
    <div className="space-y-4">
      {/* Header & Channel Health Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Unified CRM Inbox</h2>
          <p className="text-xs text-subtle">
            WhatsApp · Instagram · Gmail · SMS · Phone · YouTube — shared across K. Chinnadurai &amp; Co.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {channels.map((ch) => (
            <span
              key={ch.channel}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                ch.connected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rule bg-panel text-subtle"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ch.connected ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {ch.label}
            </span>
          ))}
        </div>
      </div>

      {/* 3-Column Desktop Layout */}
      <div className="grid min-h-[680px] grid-cols-1 overflow-hidden rounded-2xl border border-rule bg-surface lg:grid-cols-12">
        {/* LEFT: Conversations, Filters & Unread Counts */}
        <div className="flex flex-col border-b border-rule lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b border-rule p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, phone, tag..."
                className="w-full rounded-lg border border-rule bg-panel py-1.5 pl-8 pr-2.5 text-xs text-ink"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="rounded-lg border border-rule bg-surface px-2 py-1 text-[11px] text-ink"
              >
                <option value="">All Channels</option>
                {Object.entries(CHANNEL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-rule bg-surface px-2 py-1 text-[11px] text-ink"
              >
                <option value="">All ({counts.all || 0})</option>
                <option value="new">New ({counts.new || 0})</option>
                <option value="needs_attention">Needs Attn ({counts.needs_attention || 0})</option>
                <option value="awaiting_customer">Awaiting ({counts.awaiting_customer || 0})</option>
                <option value="follow_up">Follow-up ({counts.follow_up || 0})</option>
                <option value="resolved">Resolved ({counts.resolved || 0})</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-rule">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-subtle">
                <MessageSquare className="mx-auto mb-2 h-7 w-7 opacity-40" />
                No live conversations yet. Connect WhatsApp Coexistence or Instagram to receive real customer messages.
              </div>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => openThread(c.id)}
                  className={`w-full p-3 text-left transition hover:bg-panel ${
                    selectedId === c.id ? "bg-accent-soft/60" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-ink">
                      {c.customer_name}
                    </span>
                    {c.unread_count > 0 && (
                      <span className="rounded-full bg-[#F80088] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted">
                    {c.last_message_preview}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-subtle">
                    <span>{CHANNEL_LABELS[c.channel]}</span>
                    {c.lock && <Lock className="h-3 w-3 text-amber-600" />}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* CENTER: Thread & Reply Composer */}
        <div className="flex flex-col border-b border-rule lg:col-span-6 lg:border-b-0 lg:border-r">
          {!activeConv ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-xs text-subtle">
              <MessageSquare className="mb-3 h-10 w-10 opacity-30" />
              Select a conversation to view messages, Shopify order context, and AI reply suggestions.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink">{activeConv.customer_name}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold capitalize ${STATUS_BADGE[activeConv.status]}`}
                    >
                      {activeConv.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-[11px] text-subtle">
                    {CHANNEL_LABELS[activeConv.channel]} ·{" "}
                    {activeConv.customer_phone || activeConv.customer_email || activeConv.customer_handle || "—"}
                  </div>
                </div>
                <select
                  value={activeConv.status}
                  onChange={(e) => changeStatus(e.target.value as CrmConversationStatus)}
                  className="rounded-lg border border-rule bg-surface px-2.5 py-1 text-xs text-ink"
                >
                  <option value="new">New</option>
                  <option value="needs_attention">Needs Attention</option>
                  <option value="awaiting_customer">Awaiting Customer</option>
                  <option value="follow_up">Follow-up Required</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              {activeLock && (
                <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">
                  <Lock className="h-3.5 w-3.5" />
                  Currently being replied to by {activeLock.staff_name}.
                </div>
              )}

              <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
                {activeConv.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 ${
                      m.direction === "internal_note"
                        ? "border border-amber-200 bg-amber-50 text-amber-900"
                        : m.direction === "outbound"
                        ? "ml-auto bg-[#F80088] text-white"
                        : "border border-rule bg-panel text-ink"
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] opacity-80">
                      {m.sender_type === "ai" && <Bot className="h-3 w-3" />}
                      {m.direction === "internal_note" && <StickyNote className="h-3 w-3" />}
                      <span className="font-semibold">{m.sender_name}</span> · {m.timestamp_ist}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                  </div>
                ))}
              </div>

              {/* Composer */}
              <form onSubmit={sendReply} className="border-t border-rule p-3 space-y-2">
                {aiWarning && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {aiWarning}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsNoteMode(false)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        !isNoteMode ? "bg-[#F80088] text-white" : "bg-panel text-muted"
                      }`}
                    >
                      Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsNoteMode(true)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        isNoteMode ? "bg-amber-500 text-white" : "bg-panel text-muted"
                      }`}
                    >
                      Internal Note
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={askAiAssist}
                    className="inline-flex items-center gap-1 rounded-md border border-pink-200 bg-pink-50 px-2.5 py-1 text-[11px] font-semibold text-[#F80088] hover:bg-pink-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    {aiLoading ? "Drafting..." : "AI Suggest Reply (EN/TA)"}
                  </button>
                </div>

                <div className="flex gap-1 overflow-x-auto pb-1">
                  {KC_COMPANY_KB.quick_replies.map((qr) => (
                    <button
                      key={qr.id}
                      type="button"
                      onClick={() => setReplyText(qr.text)}
                      className="shrink-0 rounded-full border border-rule bg-panel px-2.5 py-0.5 text-[10.5px] text-muted hover:text-ink"
                    >
                      {qr.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      isNoteMode
                        ? "Add an internal team note..."
                        : "Type a reply in English or Tamil..."
                    }
                    className="w-full resize-none rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink focus:border-[#F80088] focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="inline-flex items-center justify-center rounded-lg bg-[#F80088] px-4 text-white hover:bg-[#d80076] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* RIGHT: Customer Profile & Matched Shopify Orders */}
        <div className="flex flex-col p-4 space-y-4 overflow-y-auto lg:col-span-3 text-xs">
          <div>
            <h3 className="font-bold text-ink">Customer &amp; Orders</h3>
            <p className="text-[11px] text-subtle">Linked directly to KC Order Desk</p>
          </div>
          {!activeConv ? (
            <p className="text-subtle">Customer details &amp; Shopify order history appear here.</p>
          ) : (
            <>
              <div className="rounded-xl border border-rule bg-panel/50 p-3 space-y-1">
                <div className="font-bold text-ink">{activeConv.customer_name}</div>
                <div className="flex items-center gap-1.5 text-muted">
                  <Phone className="h-3 w-3" /> {activeConv.customer_phone || "—"}
                </div>
                {activeConv.intent && (
                  <div className="pt-1 text-[11px] text-subtle">
                    Intent: <strong className="text-ink">{activeConv.intent}</strong> · Sentiment:{" "}
                    <strong className="text-ink">{activeConv.sentiment}</strong>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-ink">
                  Shopify Orders ({matchedOrders.length})
                </div>
                {matchedOrders.length === 0 ? (
                  <p className="text-subtle">No matching Shopify orders by phone/email.</p>
                ) : (
                  matchedOrders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-rule p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink">{o.shopify_order_number}</span>
                        <span className="font-semibold tabular-nums">
                          ₹{Number(o.total_amount).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted capitalize">
                        {o.shopify_payment_status} · {o.shopify_fulfillment_status}
                      </div>
                      {o.shopify_payment_status === "partially_paid" &&
                        typeof o.outstanding_amount === "number" && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            COD Balance: ₹{o.outstanding_amount}
                          </div>
                        )}
                      {o.tracking_number && (
                        <div className="font-mono text-[10.5px] text-subtle">
                          Track: {o.tracking_number}
                        </div>
                      )}
                      <div className="flex gap-2 pt-1">
                        <Link
                          href={`/orders?search=${encodeURIComponent(o.shopify_order_number)}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F80088] hover:underline"
                        >
                          Open Order <ExternalLink className="h-3 w-3" />
                        </Link>
                        <Link
                          href={`/integrations/indiapost?orderId=${encodeURIComponent(o.id)}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-ink"
                        >
                          <Truck className="h-3 w-3" /> Dispatch
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {activeConv.status !== "resolved" && (
                <button
                  onClick={() => changeStatus("resolved")}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <CheckCircle2 className="h-4 w-4" /> Mark Resolved
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
