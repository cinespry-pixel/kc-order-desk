"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Hash,
  Link2,
  MessageCircle,
  Reply,
  Search,
  Send,
  Smile,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatIstDateTime, getIstBusinessDate } from "@/lib/timezone";
import type { ChatMessage, Profile } from "@/lib/types";

const CHANNELS = [
  { key: "general", label: "#general", desc: "All 8 teammates" },
  { key: "order-desk", label: "#order-desk", desc: "Sasi · Nithiya · Kumutha" },
  { key: "content-studio", label: "#content-studio", desc: "Shoots, edits & reels" },
  { key: "urgent-updates", label: "#urgent-updates", desc: "Priority escalations" },
];

const QUICK_EMOJIS = ["👍", "❤️", "🔥", "✅", "📦", "🎬", "📸", "🙌"];

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function formatTimeOnly(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function formatDayLabel(iso: string) {
  const msgDay = getIstBusinessDate(iso);
  const today = getIstBusinessDate();
  if (msgDay === today) return "Today";
  return msgDay;
}

export function TeamChatView({
  user,
  profiles,
  initialMessages,
}: {
  user: Profile;
  profiles: Profile[];
  initialMessages: ChatMessage[];
}) {
  const { pushToast } = useToast();
  const [activeChannel, setActiveChannel] = useState("general");
  const [activeDmId, setActiveDmId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [sidebarFilter, setSidebarFilter] = useState("");
  const [msgSearch, setMsgSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const [body, setBody] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [showMentionTray, setShowMentionTray] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [reactions, setReactions] = useState<Record<string, Record<string, number>>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function loadChannel(channelKey: string) {
    const res = await fetch(`/api/chat?channel=${encodeURIComponent(channelKey)}`);
    if (res.ok) {
      const data = (await res.json()) as { messages: ChatMessage[] };
      setMessages(data.messages);
    }
  }

  useEffect(() => {
    loadChannel(activeChannel);
    const poll = setInterval(() => loadChannel(activeChannel), 3500);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return () => clearInterval(poll);

    const rtChannel = supabase
      .channel(`kc-chat-${activeChannel}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "team_chat_messages" },
        () => loadChannel(activeChannel)
      )
      .subscribe();

    return () => {
      clearInterval(poll);
      supabase.removeChannel(rtChannel);
    };
  }, [activeChannel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeChannel]);

  function selectDm(peer: Profile) {
    const pair = [user.id, peer.id].sort().join(":");
    setActiveDmId(peer.id);
    setActiveChannel(`dm:${pair}`);
    setReplyTarget(null);
  }

  function selectChannel(key: string) {
    setActiveDmId(null);
    setActiveChannel(key);
    setReplyTarget(null);
  }

  function toggleReaction(messageId: string, emoji: string) {
    setReactions((prev) => {
      const current = prev[messageId] || {};
      const nextCount = (current[emoji] || 0) + 1;
      return {
        ...prev,
        [messageId]: {
          ...current,
          [emoji]: nextCount > 1 ? 0 : 1,
        },
      };
    });
  }

  function insertText(snippet: string) {
    setBody((prev) => (prev ? `${prev}${prev.endsWith(" ") ? "" : " "}${snippet}` : snippet));
    inputRef.current?.focus();
  }

  async function copyMessageText(m: ChatMessage) {
    try {
      await navigator.clipboard.writeText(m.body);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      pushToast("Clipboard unavailable", { variant: "info" });
    }
  }

  async function submitMessage() {
    if (!body.trim() || sending) return;
    const composedBody = replyTarget
      ? `> Reply to ${replyTarget.sender_name}: "${replyTarget.body.slice(0, 75)}${
          replyTarget.body.length > 75 ? "…" : ""
        }"\n${body.trim()}`
      : body.trim();

    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel_key: activeChannel,
          recipient_id: activeDmId,
          body: composedBody,
          reference_url: refUrl.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Failed to send");
      const data = (await res.json()) as { message?: ChatMessage };
      if (data.message) {
        setMessages((prev) =>
          prev.some((x) => x.id === data.message?.id) ? prev : [...prev, data.message!]
        );
      } else {
        await loadChannel(activeChannel);
      }
      setBody("");
      setRefUrl("");
      setShowLinkInput(false);
      setReplyTarget(null);
      setShowEmojiTray(false);
      setShowMentionTray(false);
    } catch {
      pushToast("Message failed to send", { variant: "error" });
    } finally {
      setSending(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    await submitMessage();
  }

  const activeDmPeer = activeDmId ? profiles.find((p) => p.id === activeDmId) : null;
  const activePublicChannel = CHANNELS.find((c) => c.key === activeChannel);

  const filteredChannels = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    return q
      ? CHANNELS.filter(
          (c) => c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
        )
      : CHANNELS;
  }, [sidebarFilter]);

  const filteredPeers = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    return profiles
      .filter((p) => p.id !== user.id)
      .filter(
        (p) =>
          !q ||
          p.full_name.toLowerCase().includes(q) ||
          (p.job_title || p.role_id).toLowerCase().includes(q)
      );
  }, [profiles, user.id, sidebarFilter]);

  const visibleMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return q
      ? messages.filter(
          (m) =>
            m.body.toLowerCase().includes(q) ||
            (m.sender_name || "").toLowerCase().includes(q)
        )
      : messages;
  }, [messages, msgSearch]);

  return (
    <div className="space-y-4 animate-kc-fade-up">
      <div className="flex flex-col gap-2 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            WhatsApp &amp; Discord Style Hub · Real-Time Team Channels &amp; Direct Messages
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">Team Chat</h1>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-emerald">
          <span className="h-2 w-2 rounded-full bg-emerald animate-pulse" />
          <span>{profiles.length} Teammates Connected</span>
        </div>
      </div>

      {/* Main Split Window */}
      <div className="grid grid-cols-1 border border-rule-strong bg-surface md:grid-cols-12 min-h-[600px]">
        {/* Left Discord/WhatsApp Sidebar */}
        <aside className="flex flex-col border-b border-rule bg-panel md:col-span-4 md:border-b-0 md:border-r">
          <div className="border-b border-rule p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                value={sidebarFilter}
                onChange={(e) => setSidebarFilter(e.target.value)}
                placeholder="Find channel or teammate…"
                className="h-8 w-full border border-rule-strong bg-surface pl-8 pr-2.5 text-[12px] outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-4 max-h-[260px] md:max-h-[560px]">
            <div>
              <div className="editorial-label mb-1.5 px-1">Channels</div>
              <div className="space-y-1">
                {filteredChannels.map((c) => {
                  const active = activeChannel === c.key && !activeDmId;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => selectChannel(c.key)}
                      className={`group relative flex w-full items-center justify-between border px-2.5 py-2 text-left text-[12px] transition-all duration-150 ${
                        active
                          ? "border-accent bg-surface font-semibold text-ink"
                          : "border-transparent hover:border-rule hover:bg-surface/60 text-ink"
                      }`}
                    >
                      {active && (
                        <span className="absolute bottom-1 left-0 top-1 w-[3px] bg-accent" />
                      )}
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center border font-mono text-[11px] ${
                            active
                              ? "border-accent bg-accent text-accent-ink"
                              : "border-rule bg-surface text-muted group-hover:text-ink"
                          }`}
                        >
                          <Hash className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{c.label.replace("#", "")}</span>
                      </span>
                      <span className="ml-2 truncate font-mono text-[10px] text-muted">
                        {c.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="editorial-label mb-1.5 px-1">Direct Messages</div>
              <div className="space-y-1">
                {filteredPeers.map((p) => {
                  const isActive = activeDmId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectDm(p)}
                      className={`relative flex w-full items-center justify-between border px-2.5 py-1.5 text-left text-[12px] transition-all duration-150 ${
                        isActive
                          ? "border-accent bg-surface font-semibold text-ink"
                          : "border-transparent hover:border-rule hover:bg-surface/60 text-ink"
                      }`}
                    >
                      {isActive && (
                        <span className="absolute bottom-1 left-0 top-1 w-[3px] bg-accent" />
                      )}
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center border border-rule-strong bg-surface font-mono text-[10px] font-semibold text-accent">
                          {getInitials(p.full_name)}
                          <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-surface bg-emerald" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px]">{p.full_name}</span>
                          <span className="block truncate font-mono text-[10px] text-muted">
                            {p.job_title || p.role_id}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Conversation Canvas */}
        <section className="flex flex-col md:col-span-8 bg-canvas/40">
          {/* Conversation Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-surface px-4 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-accent bg-accent text-accent-ink font-mono text-[11px] font-semibold">
                {activeDmPeer ? getInitials(activeDmPeer.full_name) : <Hash className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-ink">
                  {activeDmPeer
                    ? activeDmPeer.full_name
                    : activePublicChannel?.label || "#general"}
                </div>
                <div className="truncate font-mono text-[10px] uppercase text-muted">
                  {activeDmPeer
                    ? `${activeDmPeer.job_title || activeDmPeer.role_id} · Direct Message`
                    : activePublicChannel?.desc}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {searchOpen && (
                <input
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder="Search messages…"
                  className="h-7 w-40 border border-rule-strong bg-canvas px-2 text-[12px] outline-none focus:border-accent animate-kc-pop-in"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setMsgSearch("");
                }}
                aria-label="Search chat messages"
                className={`inline-flex h-7 w-7 items-center justify-center border transition-colors ${
                  searchOpen
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-rule bg-panel text-muted hover:text-ink"
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center gap-1 border border-emerald/40 bg-emerald-soft px-2 py-0.5 font-mono text-[10px] uppercase text-emerald">
                <MessageCircle className="h-3 w-3" /> Live
              </span>
            </div>
          </div>

          {/* Scrollable Message Thread */}
          <div className="flex-1 space-y-2 overflow-y-auto p-4 max-h-[450px]">
            {visibleMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                <div className="flex h-11 w-11 items-center justify-center border border-accent bg-accent-soft text-accent">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div className="mt-3 text-[13px] font-semibold text-ink">
                  Start the conversation
                </div>
                <p className="mt-1 max-w-xs text-[12px] text-muted">
                  No messages yet here. Tag teammates with @name, discuss orders, or drop a reel reference link.
                </p>
              </div>
            ) : (
              visibleMessages.map((m, idx) => {
                const isMine = m.sender_id === user.id;
                const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                const sameSenderCluster =
                  prev &&
                  prev.sender_id === m.sender_id &&
                  new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 300_000;
                const showDateHeader =
                  !prev || formatDayLabel(prev.created_at) !== formatDayLabel(m.created_at);

                const msgReactions = Object.entries(reactions[m.id] || {}).filter(
                  ([, cnt]) => cnt > 0
                );

                // Parse quote header if present
                const lines = m.body.split("\n");
                const hasQuote = lines[0]?.startsWith("> Reply to ");
                const quoteLine = hasQuote ? lines[0].replace(/^> /, "") : null;
                const mainBody = hasQuote ? lines.slice(1).join("\n") : m.body;

                return (
                  <React.Fragment key={m.id}>
                    {showDateHeader && (
                      <div className="my-3 flex items-center gap-3">
                        <div className="h-px flex-1 bg-rule" />
                        <span className="border border-rule bg-surface px-2.5 py-0.5 font-mono text-[10px] uppercase text-muted">
                          {formatDayLabel(m.created_at)}
                        </span>
                        <div className="h-px flex-1 bg-rule" />
                      </div>
                    )}

                    <div
                      className={`group flex flex-col animate-kc-pop-in ${
                        isMine ? "items-end" : "items-start"
                      } ${sameSenderCluster ? "mt-0.5" : "mt-2.5"}`}
                    >
                      <div
                        className={`flex max-w-[88%] sm:max-w-[78%] gap-2 ${
                          isMine ? "flex-row-reverse" : "flex-row"
                        }`}
                      >
                        {!isMine && (
                          <div className="w-7 shrink-0">
                            {!sameSenderCluster && (
                              <div className="flex h-7 w-7 items-center justify-center border border-rule-strong bg-surface font-mono text-[10px] font-semibold text-accent">
                                {getInitials(m.sender_name || "KC")}
                              </div>
                            )}
                          </div>
                        )}

                        <div
                          className={`relative border px-3 py-2 text-[13px] transition-colors ${
                            isMine
                              ? "border-accent/40 bg-accent-soft text-ink"
                              : "border-rule-strong bg-surface text-ink"
                          }`}
                        >
                          {!sameSenderCluster && (
                            <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
                              <span className="font-semibold text-ink">
                                {isMine ? "You" : m.sender_name}{" "}
                                <span className="font-mono text-[10px] font-normal text-muted">
                                  · {m.sender_title}
                                </span>
                              </span>
                            </div>
                          )}

                          {quoteLine && (
                            <div className="mb-1.5 border-l-2 border-accent bg-panel/70 px-2 py-1 font-mono text-[10px] text-muted">
                              {quoteLine}
                            </div>
                          )}

                          <p className="whitespace-pre-wrap break-words leading-relaxed text-ink">
                            {mainBody}
                          </p>

                          {m.reference_url && (
                            <a
                              href={m.reference_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1.5 inline-flex items-center gap-1 border border-accent/30 bg-surface px-2 py-1 font-mono text-[11px] text-accent hover:underline"
                            >
                              <Link2 className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[240px]">{m.reference_url}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          )}

                          <div className="mt-1 flex items-center justify-between gap-3">
                            {msgReactions.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {msgReactions.map(([emoji, count]) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => toggleReaction(m.id, emoji)}
                                    className="inline-flex items-center gap-1 border border-accent/40 bg-surface px-1.5 py-0.5 text-[11px]"
                                  >
                                    <span>{emoji}</span>
                                    <span className="font-mono text-[10px]">{count}</span>
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span />
                            )}
                            <span
                              className="inline-flex items-center gap-1 font-mono text-[9px] text-subtle"
                              title={formatIstDateTime(m.created_at)}
                            >
                              {formatTimeOnly(m.created_at)}
                              {isMine && <CheckCheck className="h-3 w-3 text-accent" />}
                            </span>
                          </div>

                          {/* Hover Discord/WhatsApp Action Pill */}
                          <div
                            className={`mt-1 hidden items-center gap-1 border border-rule-strong bg-surface p-0.5 group-hover:inline-flex ${
                              isMine ? "float-right" : ""
                            }`}
                          >
                            {["👍", "❤️", "✅", "🔥"].map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleReaction(m.id, emoji)}
                                className="px-1 py-0.5 text-[11px] hover:bg-panel"
                                title={`React ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTarget(m);
                                inputRef.current?.focus();
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 font-mono text-[10px] text-muted hover:bg-panel hover:text-ink"
                              title="Reply"
                            >
                              <Reply className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copyMessageText(m)}
                              className="inline-flex items-center px-1.5 py-0.5 text-muted hover:bg-panel hover:text-ink"
                              title="Copy text"
                            >
                              {copiedId === m.id ? (
                                <Check className="h-3 w-3 text-emerald" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* WhatsApp/Discord Rich Composer */}
          <form onSubmit={handleSend} className="border-t border-rule bg-surface p-3 space-y-2">
            {replyTarget && (
              <div className="flex items-center justify-between gap-2 border-l-2 border-accent bg-panel px-2.5 py-1.5 text-[11px] animate-kc-pop-in">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-accent">
                    Replying to {replyTarget.sender_name}:{" "}
                  </span>
                  <span className="text-muted">{replyTarget.body}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="text-muted hover:text-ink"
                  aria-label="Cancel reply"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {showEmojiTray && (
              <div className="flex flex-wrap gap-1 border border-rule bg-panel p-1.5 animate-kc-pop-in">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => insertText(em)}
                    className="px-2 py-1 text-[14px] hover:bg-surface"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {showMentionTray && (
              <div className="flex flex-wrap gap-1 border border-rule bg-panel p-1.5 animate-kc-pop-in">
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      insertText(`@${p.full_name.split(" ")[0]}`);
                      setShowMentionTray(false);
                    }}
                    className="border border-rule bg-surface px-2 py-0.5 font-mono text-[10px] hover:border-accent hover:text-accent"
                  >
                    @{p.full_name}
                  </button>
                ))}
              </div>
            )}

            {showLinkInput && (
              <div className="flex items-center gap-2 animate-kc-pop-in">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                <input
                  value={refUrl}
                  onChange={(e) => setRefUrl(e.target.value)}
                  placeholder="Paste reel / Shopify order / Google Drive reference link…"
                  className="h-8 flex-1 border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] outline-none focus:border-accent"
                />
              </div>
            )}

            <div className="flex items-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowEmojiTray((v) => !v)}
                aria-label="Toggle emoji tray"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border transition-colors ${
                  showEmojiTray
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-rule-strong bg-panel text-muted hover:text-ink"
                }`}
              >
                <Smile className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowMentionTray((v) => !v)}
                aria-label="Mention teammate"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border transition-colors ${
                  showMentionTray
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-rule-strong bg-panel text-muted hover:text-ink"
                }`}
              >
                <AtSign className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowLinkInput((v) => !v)}
                aria-label="Attach reference link"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border transition-colors ${
                  showLinkInput || refUrl
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-rule-strong bg-panel text-muted hover:text-ink"
                }`}
              >
                <Link2 className="h-4 w-4" />
              </button>

              <textarea
                ref={inputRef}
                rows={1}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitMessage();
                  }
                }}
                placeholder="Write a message to your team… (Enter to send)"
                className="min-h-[36px] max-h-28 flex-1 resize-none border border-rule-strong bg-canvas px-3 py-2 text-[13px] outline-none transition-colors focus:border-accent"
              />

              <button
                type="submit"
                disabled={sending || !body.trim()}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 bg-accent px-4 text-[12px] font-medium text-accent-ink transition-all duration-150 hover:opacity-95 active:scale-[0.97] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
