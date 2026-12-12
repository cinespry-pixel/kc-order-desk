"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Hash, Link2, MessageCircle, Send } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime } from "@/lib/timezone";
import type { ChatMessage, Profile } from "@/lib/types";

const CHANNELS = [
  { key: "general", label: "#general", desc: "All 8 teammates" },
  { key: "order-desk", label: "#order-desk", desc: "Orders, dispatch & holds" },
  { key: "content-studio", label: "#content-studio", desc: "Shoots, edits & reels" },
  { key: "urgent-updates", label: "#urgent-updates", desc: "Priority escalations" },
];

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
  const [body, setBody] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [sending, setSending] = useState(false);

  async function loadChannel(channelKey: string) {
    const res = await fetch(`/api/chat?channel=${encodeURIComponent(channelKey)}`);
    if (res.ok) {
      const data = (await res.json()) as { messages: ChatMessage[] };
      setMessages(data.messages);
    }
  }

  useEffect(() => {
    loadChannel(activeChannel);
    const id = setInterval(() => loadChannel(activeChannel), 4000);
    return () => clearInterval(id);
  }, [activeChannel]);

  function selectDm(peer: Profile) {
    const pair = [user.id, peer.id].sort().join(":");
    setActiveDmId(peer.id);
    setActiveChannel(`dm:${pair}`);
  }

  function selectChannel(key: string) {
    setActiveDmId(null);
    setActiveChannel(key);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel_key: activeChannel,
          recipient_id: activeDmId,
          body,
          reference_url: refUrl.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Failed to send");
      setBody("");
      setRefUrl("");
      await loadChannel(activeChannel);
    } catch {
      pushToast("Message failed to send", { variant: "error" });
    } finally {
      setSending(false);
    }
  }

  const activeDmPeer = activeDmId ? profiles.find((p) => p.id === activeDmId) : null;
  const activePublicChannel = CHANNELS.find((c) => c.key === activeChannel);

  return (
    <div className="space-y-4">
      <div className="border-b border-rule pb-3">
        <div className="editorial-label">
          Team &amp; Creative Hub · Live Channels &amp; Direct Messages
        </div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">Team Chat</h1>
      </div>

      <div className="grid grid-cols-1 border border-rule-strong bg-surface md:grid-cols-12 min-h-[540px]">
        {/* Channels + Direct Messages Sidebar */}
        <aside className="border-b border-rule bg-panel p-3 md:col-span-4 md:border-b-0 md:border-r space-y-4">
          <div>
            <div className="editorial-label mb-1.5">Team Channels</div>
            <div className="space-y-1">
              {CHANNELS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectChannel(c.key)}
                  className={`flex w-full items-center justify-between px-2.5 py-2 text-left text-[12px] ${
                    activeChannel === c.key
                      ? "bg-ink font-semibold text-surface"
                      : "hover:bg-panel-hover text-ink"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5" />
                    <span>{c.label.replace("#", "")}</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-75">{c.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="editorial-label mb-1.5">Direct Messages</div>
            <div className="space-y-1">
              {profiles
                .filter((p) => p.id !== user.id)
                .map((p) => {
                  const isActive = activeDmId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectDm(p)}
                      className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[12px] ${
                        isActive
                          ? "bg-ink font-semibold text-surface"
                          : "hover:bg-panel-hover text-ink"
                      }`}
                    >
                      <span className="truncate">{p.full_name}</span>
                      <span className="font-mono text-[10px] opacity-75 shrink-0 ml-2">
                        {p.job_title || p.role_id}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </aside>

        {/* Active Conversation Pane */}
        <section className="flex flex-col md:col-span-8">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <div>
              <div className="text-[14px] font-semibold">
                {activeDmPeer
                  ? `DM · ${activeDmPeer.full_name}`
                  : activePublicChannel?.label || "#general"}
              </div>
              <div className="font-mono text-[10px] uppercase text-muted">
                {activeDmPeer
                  ? activeDmPeer.job_title || activeDmPeer.role_id
                  : activePublicChannel?.desc}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-emerald">
              <MessageCircle className="h-3 w-3" /> Live
            </span>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4 max-h-[420px]">
            {messages.length === 0 ? (
              <div className="py-12 text-center text-[12px] text-muted">
                No messages yet in this conversation. Say hello or share an order/content link.
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.sender_id === user.id;
                return (
                  <div
                    key={m.id}
                    className={`border p-2.5 text-[13px] ${
                      isMine ? "border-accent/40 bg-accent-soft/40" : "border-rule bg-canvas"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-ink">
                        {m.sender_name}{" "}
                        <span className="font-mono font-normal text-muted">
                          · {m.sender_title}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-subtle">
                        {formatIstDateTime(m.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-ink">{m.body}</p>
                    {m.reference_url && (
                      <a
                        href={m.reference_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>{m.reference_url}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSend} className="border-t border-rule bg-panel p-3 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a message to your team…"
                className="h-9 flex-1 border border-rule-strong bg-surface px-3 text-[13px] outline-none focus:border-accent"
              />
              <input
                value={refUrl}
                onChange={(e) => setRefUrl(e.target.value)}
                placeholder="Optional link…"
                className="h-9 sm:w-44 border border-rule-strong bg-surface px-2.5 font-mono text-[12px]"
              />
              <button
                type="submit"
                disabled={sending || !body.trim()}
                className="inline-flex h-9 items-center justify-center gap-1.5 bg-accent px-4 text-[12px] font-medium text-accent-ink disabled:opacity-50"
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
