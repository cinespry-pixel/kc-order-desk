"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowLeft,
  AtSign,
  Check,
  CheckCheck,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Hash,
  Link2,
  MessageCircle,
  Paperclip,
  Pin,
  Reply,
  Search,
  Send,
  Smile,
  SmilePlus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { Button, PageHeader, UserAvatar } from "@/components/ui/primitives";
import type { ChatSidebarMetadata } from "@/lib/data-repository";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatIstDateTime, getIstBusinessDate } from "@/lib/timezone";
import type { ChatAttachment, ChatMessage, Profile } from "@/lib/types";

const CHANNELS = [
  { key: "general", label: "#general", desc: "All 8 teammates" },
  { key: "order-desk", label: "#order-desk", desc: "Sasi · Nithiya · Kumutha" },
  { key: "content-studio", label: "#content-studio", desc: "Shoots, edits & reels" },
  { key: "urgent-updates", label: "#urgent-updates", desc: "Priority escalations" },
];

const QUICK_EMOJIS = ["👍", "❤️", "🔥", "✅", "😂", "🙌", "📦", "🎬", "📸", "💯"];
const FAST_REACT_BAR = ["👍", "❤️", "🔥", "✅", "😂", "🙌"];

function computeMessagesDigest(list: ChatMessage[]) {
  if (list.length === 0) return "empty";
  return list
    .map(
      (m) =>
        `${m.id}:${m.edited_at || ""}:${m.is_pinned ? 1 : 0}:${JSON.stringify(m.reactions || {})}`
    )
    .join("|");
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
  initialMeta,
}: {
  user: Profile;
  profiles: Profile[];
  initialMessages: ChatMessage[];
  initialMeta?: ChatSidebarMetadata;
}) {
  const { pushToast } = useToast();
  const [activeChannel, setActiveChannel] = useState("general");
  const [activeDmId, setActiveDmId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"list" | "thread">("thread");
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [meta, setMeta] = useState<ChatSidebarMetadata>(
    initialMeta || { unreadByChannel: {}, onlineUserIds: [user.id], peerReadAt: {} }
  );

  const [sidebarFilter, setSidebarFilter] = useState("");
  const [msgSearch, setMsgSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);

  const [body, setBody] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, { name: string; ts: number }>>({});
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const prevLenRef = useRef(initialMessages.length);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const channelCacheRef = useRef<Record<string, ChatMessage[]>>({
    general: initialMessages,
  });
  const activeChannelRef = useRef(activeChannel);
  activeChannelRef.current = activeChannel;
  const lastTypingSentRef = useRef(0);
  const broadcastRef = useRef<{
    sendTyping: () => void;
    sendEvent: (event: "new_msg" | "reaction" | "msg_update" | "msg_delete", payload: unknown) => void;
  } | null>(null);

  const syncChannelCache = useCallback((channelKey: string, nextList: ChatMessage[]) => {
    channelCacheRef.current[channelKey] = nextList;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 80;
    isNearBottomRef.current = near;
    setShowScrollBtn(!near);
  }, []);

  const loadChannel = useCallback(async (channelKey: string, markRead = false) => {
    const qs = new URLSearchParams({ channel: channelKey });
    if (markRead) qs.set("markRead", "1");
    const res = await fetch(`/api/chat?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as {
        messages: ChatMessage[];
        unreadByChannel: Record<string, number>;
        onlineUserIds: string[];
        peerReadAt: Record<string, string>;
      };
      syncChannelCache(channelKey, data.messages);
      if (activeChannelRef.current === channelKey) {
        setMessages((prev) => {
          const prevReal = prev.filter((m) => !m.id.startsWith("opt-"));
          if (computeMessagesDigest(prevReal) === computeMessagesDigest(data.messages)) {
            const optimistic = prev.filter((m) => m.id.startsWith("opt-"));
            return optimistic.length === 0 ? prev : [...data.messages, ...optimistic];
          }
          return data.messages;
        });
      }
      setMeta({
        unreadByChannel: data.unreadByChannel || {},
        onlineUserIds: data.onlineUserIds || [user.id],
        peerReadAt: data.peerReadAt || {},
      });
    }
  }, [syncChannelCache, user.id]);

  useEffect(() => {
    const cached = channelCacheRef.current[activeChannel];
    if (cached) {
      prevLenRef.current = cached.length;
      setMessages(cached);
    } else {
      prevLenRef.current = 0;
    }
    isNearBottomRef.current = true;
    loadChannel(activeChannel, true);
    const poll = setInterval(() => loadChannel(activeChannel, isNearBottomRef.current), 4500);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return () => clearInterval(poll);

    const rtChannel = supabase
      .channel(`kc-chat-${activeChannel}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages" },
        () => loadChannel(activeChannel, isNearBottomRef.current)
      )
      .on("broadcast", { event: "typing" }, (payload) => {
        const p = payload.payload as { userId?: string; name?: string } | undefined;
        if (!p?.userId || p.userId === user.id) return;
        setTypingUsers((prev) => ({
          ...prev,
          [p.userId!]: { name: p.name || "Teammate", ts: Date.now() },
        }));
      })
      .on("broadcast", { event: "new_msg" }, (payload) => {
        const incoming = payload.payload as ChatMessage | undefined;
        if (!incoming?.id || incoming.sender_id === user.id) return;
        setMessages((prev) => {
          const next = prev.some((x) => x.id === incoming.id) ? prev : [...prev, incoming];
          syncChannelCache(activeChannel, next);
          return next;
        });
      })
      .on("broadcast", { event: "reaction" }, (payload) => {
        const updated = payload.payload as ChatMessage | undefined;
        if (!updated?.id) return;
        setMessages((prev) => {
          const next = prev.map((m) => (m.id === updated.id ? updated : m));
          syncChannelCache(activeChannel, next);
          return next;
        });
      })
      .on("broadcast", { event: "msg_update" }, (payload) => {
        const updated = payload.payload as ChatMessage | undefined;
        if (!updated?.id) return;
        setMessages((prev) => {
          const next = prev.map((m) => (m.id === updated.id ? updated : m));
          syncChannelCache(activeChannel, next);
          return next;
        });
      })
      .on("broadcast", { event: "msg_delete" }, (payload) => {
        const p = payload.payload as { id?: string } | undefined;
        if (!p?.id) return;
        setMessages((prev) => {
          const next = prev.filter((m) => m.id !== p.id);
          syncChannelCache(activeChannel, next);
          return next;
        });
      })
      .subscribe();

    broadcastRef.current = {
      sendTyping: () => {
        const now = Date.now();
        if (now - lastTypingSentRef.current < 1800) return;
        lastTypingSentRef.current = now;
        rtChannel.send({
          type: "broadcast",
          event: "typing",
          payload: { userId: user.id, name: user.full_name },
        });
      },
      sendEvent: (event, payload) => {
        rtChannel.send({
          type: "broadcast",
          event,
          payload,
        });
      },
    };

    return () => {
      clearInterval(poll);
      broadcastRef.current = null;
      supabase.removeChannel(rtChannel);
    };
  }, [activeChannel, loadChannel, syncChannelCache, user.id, user.full_name]);

  // Prune stale typing indicators every 1.5s
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const next: Record<string, { name: string; ts: number }> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.ts < 3500) {
            next[k] = v;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(id);
  }, []);

  // Only scroll to bottom automatically if the user was already near bottom or sent/switched
  useEffect(() => {
    if (messages.length > prevLenRef.current && isNearBottomRef.current) {
      scrollToBottom("smooth");
    } else if (prevLenRef.current === 0 && messages.length > 0) {
      scrollToBottom("auto");
    }
    prevLenRef.current = messages.length;
  }, [messages.length, scrollToBottom]);

  // Auto-expand textarea height up to 120px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [body]);

  function selectDm(peer: Profile) {
    const pair = [user.id, peer.id].sort().join(":");
    setActiveDmId(peer.id);
    setActiveChannel(`dm:${pair}`);
    setReplyTarget(null);
    setEditingMsg(null);
    setShowPinnedOnly(false);
    setMobilePane("thread");
  }

  function selectChannel(key: string) {
    setActiveDmId(null);
    setActiveChannel(key);
    setReplyTarget(null);
    setEditingMsg(null);
    setShowPinnedOnly(false);
    setMobilePane("thread");
  }

  function handleFileSelection(file: File | undefined | null) {
    if (!file) return;
    if (file.size > 450 * 1024) {
      pushToast("Attachment must be under 450 KB", { variant: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachment({
          name: file.name,
          type: file.type || "application/octet-stream",
          data_url: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  function insertText(snippet: string) {
    setBody((prev) => (prev ? `${prev}${prev.endsWith(" ") ? "" : " "}${snippet} ` : `${snippet} `));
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

  async function handleReaction(messageId: string, emoji: string) {
    if (messageId.startsWith("opt-")) return;
    let snapshot: ChatMessage[] | null = null;
    const targetChannel = activeChannel;

    // 0ms optimistic toggle for snappy emoji response
    setMessages((prev) => {
      snapshot = prev;
      const next = prev.map((m) => {
        if (m.id !== messageId) return m;
        const reactions = { ...(m.reactions || {}) };
        const users = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
        if (users.includes(user.id)) {
          const filtered = users.filter((id) => id !== user.id);
          if (filtered.length === 0) delete reactions[emoji];
          else reactions[emoji] = filtered;
        } else {
          reactions[emoji] = [...users, user.id];
        }
        return { ...m, reactions };
      });
      syncChannelCache(targetChannel, next);
      return next;
    });

    try {
      const res = await fetch(`/api/chat/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "react", emoji }),
      });
      if (!res.ok) throw new Error("Reaction failed");
      const data = (await res.json()) as { message: ChatMessage };
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === messageId ? data.message : m));
        syncChannelCache(targetChannel, next);
        return next;
      });
      broadcastRef.current?.sendEvent("reaction", data.message);
    } catch {
      if (snapshot) {
        setMessages(snapshot);
        syncChannelCache(targetChannel, snapshot);
      }
      pushToast("Reaction sync failed", { variant: "error" });
    }
  }

  async function handleTogglePin(messageId: string) {
    if (messageId.startsWith("opt-")) return;
    const res = await fetch(`/api/chat/${messageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pin" }),
    });
    if (res.ok) {
      const data = (await res.json()) as { message: ChatMessage };
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === messageId ? data.message : m));
        syncChannelCache(activeChannel, next);
        return next;
      });
      broadcastRef.current?.sendEvent("msg_update", data.message);
      pushToast(data.message.is_pinned ? "Message pinned" : "Message unpinned", {
        variant: "info",
      });
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMsg || !editDraft.trim()) return;
    const res = await fetch(`/api/chat/${editingMsg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "edit", body: editDraft }),
    });
    if (res.ok) {
      const data = (await res.json()) as { message: ChatMessage };
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === editingMsg.id ? data.message : m));
        syncChannelCache(activeChannel, next);
        return next;
      });
      broadcastRef.current?.sendEvent("msg_update", data.message);
      setEditingMsg(null);
      setEditDraft("");
      pushToast("Message edited", { variant: "success" });
    } else {
      pushToast("Could not edit message", { variant: "error" });
    }
  }

  async function confirmDeleteMessage() {
    if (!deleteTarget) return;
    const deletedId = deleteTarget.id;
    const res = await fetch(`/api/chat/${deletedId}`, { method: "DELETE" });
    if (res.ok) {
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== deletedId);
        syncChannelCache(activeChannel, next);
        return next;
      });
      broadcastRef.current?.sendEvent("msg_delete", { id: deletedId });
      setDeleteTarget(null);
      pushToast("Message deleted", { variant: "info" });
    } else {
      pushToast("Delete failed", { variant: "error" });
    }
  }

  async function submitMessage() {
    if (!body.trim() && !attachment) return;
    const trimmed = body.trim() || (attachment ? `Shared file: ${attachment.name}` : "");
    const targetChannel = activeChannel;
    const targetDmId = activeDmId;
    const capturedRefUrl = refUrl.trim() || null;
    const capturedReply = replyTarget
      ? {
          id: replyTarget.id,
          sender_name: replyTarget.sender_name || "Teammate",
          body: replyTarget.body.slice(0, 140),
        }
      : null;
    const capturedAttachment = attachment;
    const tempId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const optimisticMsg: ChatMessage = {
      id: tempId,
      channel_key: targetChannel,
      sender_id: user.id,
      sender_name: user.full_name,
      sender_title: user.job_title || user.role_id,
      sender_initials: user.avatar_initials,
      recipient_id: targetDmId,
      body: trimmed,
      reference_url: capturedRefUrl,
      reply_to: capturedReply,
      attachment: capturedAttachment,
      reactions: {},
      is_pinned: false,
      edited_at: null,
      created_at: new Date().toISOString(),
    };

    // 0ms optimistic insert + clear composer immediately
    isNearBottomRef.current = true;
    setMessages((prev) => {
      const next = [...prev, optimisticMsg];
      syncChannelCache(targetChannel, next);
      return next;
    });
    setBody("");
    setRefUrl("");
    setShowLinkInput(false);
    setReplyTarget(null);
    setAttachment(null);
    inputRef.current?.focus();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel_key: targetChannel,
          recipient_id: targetDmId,
          body: trimmed,
          reference_url: capturedRefUrl,
          reply_to: capturedReply,
          attachment: capturedAttachment,
        }),
      });
      if (!res.ok) throw new Error("Failed to send");
      const data = (await res.json()) as { message?: ChatMessage };
      if (data.message) {
        setMessages((prev) => {
          const withoutTemp = prev.filter((x) => x.id !== tempId);
          const next = withoutTemp.some((x) => x.id === data.message!.id)
            ? withoutTemp
            : [...withoutTemp, data.message!];
          syncChannelCache(targetChannel, next);
          return next;
        });
        broadcastRef.current?.sendEvent("new_msg", data.message);
      } else {
        await loadChannel(targetChannel, true);
      }
    } catch {
      setMessages((prev) => {
        const next = prev.filter((x) => x.id !== tempId);
        syncChannelCache(targetChannel, next);
        return next;
      });
      setBody(trimmed);
      pushToast("Message failed to send", { variant: "error" });
    }
  }

  const activeDmPeer = activeDmId ? profiles.find((p) => p.id === activeDmId) : null;
  const activePublicChannel = CHANNELS.find((c) => c.key === activeChannel);
  const pinnedMessages = useMemo(() => messages.filter((m) => m.is_pinned), [messages]);
  const activeTypingList = Object.values(typingUsers).map((t) => t.name);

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
    let base = showPinnedOnly ? pinnedMessages : messages;
    const q = msgSearch.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (m) =>
          m.body.toLowerCase().includes(q) ||
          (m.sender_name || "").toLowerCase().includes(q)
      );
    }
    return base;
  }, [messages, pinnedMessages, showPinnedOnly, msgSearch]);

  const peerReadTime = meta.peerReadAt[activeChannel]
    ? new Date(meta.peerReadAt[activeChannel]).getTime()
    : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Team & Creative Hub"
        title="Team Chat"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-emerald-soft px-2.5 py-1 text-[11.5px] font-medium text-emerald">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald animate-pulse" />
            {meta.onlineUserIds.length} of {profiles.length} online
          </span>
        }
      />

      {/* Full-Height Fluid Chat Frame */}
      <div className="grid grid-cols-1 overflow-hidden rounded-[16px] border border-rule bg-surface shadow-card md:grid-cols-12 h-[calc(100vh-205px)] min-h-[520px] max-h-[820px]">
        {/* Left Rail: Channels & Direct Messages */}
        <aside
          className={`flex-col border-b border-rule bg-panel/45 md:col-span-4 md:flex md:border-b-0 md:border-r ${
            mobilePane === "list" ? "flex h-full" : "hidden"
          }`}
        >
          <div className="border-b border-rule p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                value={sidebarFilter}
                onChange={(e) => setSidebarFilter(e.target.value)}
                placeholder="Search channels or people…"
                className="h-9 w-full rounded-[10px] border border-rule bg-surface pl-8 pr-3 text-[12.5px] outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            <div>
              <div className="mb-1.5 px-2 text-[11px] font-semibold text-subtle">Channels</div>
              <div className="space-y-0.5">
                {filteredChannels.map((c) => {
                  const active = activeChannel === c.key && !activeDmId;
                  const unread = meta.unreadByChannel[c.key] || 0;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => selectChannel(c.key)}
                      className={`flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                        active
                          ? "bg-accent-soft text-accent font-semibold"
                          : "text-ink hover:bg-panel"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] ${
                            active
                              ? "bg-accent text-accent-ink"
                              : "bg-surface text-muted border border-rule"
                          }`}
                        >
                          <Hash className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px]">
                            {c.label.replace("#", "")}
                          </span>
                          <span className="block truncate text-[11px] font-normal text-muted">
                            {c.desc}
                          </span>
                        </span>
                      </span>
                      {unread > 0 && (
                        <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink tabular-nums">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 px-2 text-[11px] font-semibold text-subtle">
                Direct Messages
              </div>
              <div className="space-y-0.5">
                {filteredPeers.map((p) => {
                  const dmKey = `dm:${[user.id, p.id].sort().join(":")}`;
                  const isActive = activeDmId === p.id;
                  const isOnline = meta.onlineUserIds.includes(p.id);
                  const unread = meta.unreadByChannel[dmKey] || 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectDm(p)}
                      className={`flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-accent-soft text-accent font-semibold"
                          : "text-ink hover:bg-panel"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          name={p.full_name}
                          initials={p.avatar_initials}
                          size="sm"
                          online={isOnline}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px]">{p.full_name}</span>
                          <span className="block truncate text-[11px] font-normal text-muted">
                            {p.job_title || p.role_id}
                          </span>
                        </span>
                      </span>
                      {unread > 0 && (
                        <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink tabular-nums">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Conversation Canvas */}
        <section
          className={`relative flex-col bg-canvas/35 md:col-span-8 md:flex h-full overflow-hidden ${
            mobilePane === "thread" ? "flex" : "hidden"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingOver(false);
            handleFileSelection(e.dataTransfer.files?.[0]);
          }}
        >
          {/* Drag-and-drop indicator */}
          {isDraggingOver && (
            <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-accent bg-accent-soft/90 text-accent">
              <Upload className="h-7 w-7" />
              <p className="mt-2 text-[14px] font-semibold">Drop image or file to attach</p>
            </div>
          )}

          {/* Conversation Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-surface px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobilePane("list")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-rule bg-panel text-ink md:hidden"
                aria-label="Back to channels list"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              {activeDmPeer ? (
                <UserAvatar
                  name={activeDmPeer.full_name}
                  initials={activeDmPeer.avatar_initials}
                  size="sm"
                  online={meta.onlineUserIds.includes(activeDmPeer.id)}
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-ink">
                  <Hash className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-ink">
                  {activeDmPeer
                    ? activeDmPeer.full_name
                    : activePublicChannel?.label || "#general"}
                </div>
                <div className="truncate text-[11.5px] text-muted">
                  {activeDmPeer
                    ? `${activeDmPeer.job_title || activeDmPeer.role_id} · ${
                        meta.onlineUserIds.includes(activeDmPeer.id) ? "Online" : "Offline"
                      }`
                    : activePublicChannel?.desc}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {pinnedMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPinnedOnly((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-[8px] px-2.5 text-[12px] font-medium transition-colors ${
                    showPinnedOnly
                      ? "bg-accent-soft text-accent"
                      : "bg-panel text-muted hover:text-ink"
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                  <span>{pinnedMessages.length}</span>
                </button>
              )}
              {searchOpen && (
                <input
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder="Search conversation…"
                  className="h-8 w-40 rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12px] outline-none focus:border-accent"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setMsgSearch("");
                }}
                aria-label="Search chat messages"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors ${
                  searchOpen ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel hover:text-ink"
                }`}
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Message Feed */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 space-y-1.5 overflow-y-auto px-4 py-4"
          >
            {visibleMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-accent-soft text-accent">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <div className="mt-3 text-[15px] font-semibold text-ink">
                  {showPinnedOnly ? "No pinned messages" : "Start the conversation"}
                </div>
                <p className="mt-1 max-w-xs text-[13px] text-muted">
                  Share order notes, tag teammates with @name, or drop image/file previews cleanly.
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {visibleMessages.map((m, idx) => {
                  const isMine = m.sender_id === user.id;
                  const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                  const sameCluster =
                    prev &&
                    prev.sender_id === m.sender_id &&
                    new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() <
                      300_000;
                  const showDateHeader =
                    !prev || formatDayLabel(prev.created_at) !== formatDayLabel(m.created_at);

                  const isRead =
                    isMine && peerReadTime > 0 && new Date(m.created_at).getTime() <= peerReadTime;
                  const reactionEntries = Object.entries(m.reactions || {}).filter(
                    ([, users]) => users.length > 0
                  );

                  return (
                    <React.Fragment key={m.id}>
                      {showDateHeader && (
                        <div className="my-4 flex items-center gap-3">
                          <div className="h-px flex-1 bg-rule" />
                          <span className="rounded-full border border-rule bg-surface px-3 py-0.5 text-[11px] font-medium text-muted shadow-sm">
                            {formatDayLabel(m.created_at)}
                          </span>
                          <div className="h-px flex-1 bg-rule" />
                        </div>
                      )}

                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className={`group flex flex-col ${
                          isMine ? "items-end" : "items-start"
                        } ${sameCluster ? "mt-0.5" : "mt-3"}`}
                      >
                        <div
                          className={`flex max-w-[88%] sm:max-w-[75%] gap-2 ${
                            isMine ? "flex-row-reverse" : "flex-row"
                          }`}
                        >
                          {!isMine && (
                            <div className="w-7 shrink-0 pt-0.5">
                              {!sameCluster && (
                                <UserAvatar
                                  name={m.sender_name || "Teammate"}
                                  initials={m.sender_initials}
                                  size="xs"
                                  online={meta.onlineUserIds.includes(m.sender_id)}
                                />
                              )}
                            </div>
                          )}

                          <div className="flex flex-col">
                            <div
                              className={`relative rounded-[14px] px-3.5 py-2.5 text-[13.5px] shadow-card ${
                                isMine
                                  ? "bg-accent text-accent-ink rounded-tr-[4px]"
                                  : "border border-rule bg-surface text-ink rounded-tl-[4px]"
                              }`}
                            >
                              {!sameCluster && !isMine && (
                                <div className="mb-1 flex items-center gap-2 text-[11.5px]">
                                  <span className="font-semibold text-ink">{m.sender_name}</span>
                                  {m.sender_title && (
                                    <span className="text-muted">{m.sender_title}</span>
                                  )}
                                </div>
                              )}

                              {m.is_pinned && (
                                <div
                                  className={`mb-1 flex items-center gap-1 text-[11px] font-medium ${
                                    isMine ? "text-white/85" : "text-accent"
                                  }`}
                                >
                                  <Pin className="h-3 w-3" /> Pinned
                                </div>
                              )}

                              {m.reply_to && (
                                <div
                                  className={`mb-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-[12px] ${
                                    isMine
                                      ? "border-white/60 bg-black/15 text-white/90"
                                      : "border-accent bg-panel text-muted"
                                  }`}
                                >
                                  <div className="font-semibold">{m.reply_to.sender_name}</div>
                                  <div className="truncate">{m.reply_to.body}</div>
                                </div>
                              )}

                              <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {m.body}
                              </p>

                              {m.attachment && (
                                <div className="mt-2">
                                  {m.attachment.type.startsWith("image/") ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={m.attachment.data_url}
                                      alt={m.attachment.name}
                                      className="max-h-56 rounded-[10px] border border-black/10 object-contain"
                                    />
                                  ) : (
                                    <a
                                      href={m.attachment.data_url}
                                      download={m.attachment.name}
                                      className={`inline-flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium ${
                                        isMine
                                          ? "bg-black/15 text-white"
                                          : "bg-panel text-ink"
                                      }`}
                                    >
                                      <FileText className="h-4 w-4 shrink-0" />
                                      <span className="truncate max-w-[200px]">
                                        {m.attachment.name}
                                      </span>
                                    </a>
                                  )}
                                </div>
                              )}

                              {m.reference_url && (
                                <a
                                  href={m.reference_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`mt-2 inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[12px] font-medium hover:underline ${
                                    isMine
                                      ? "bg-black/15 text-white"
                                      : "bg-accent-soft text-accent"
                                  }`}
                                >
                                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate max-w-[240px]">
                                    {m.reference_url}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              )}

                              <div
                                className={`mt-1 flex items-center justify-end gap-1.5 text-[10.5px] tabular-nums ${
                                  isMine ? "text-white/80" : "text-subtle"
                                }`}
                                title={formatIstDateTime(m.created_at)}
                              >
                                {m.edited_at && <span>edited</span>}
                                <span>{formatTimeOnly(m.created_at)}</span>
                                {isMine && (
                                  <CheckCheck
                                    className={`h-3.5 w-3.5 ${
                                      isRead ? "text-white" : "text-white/60"
                                    }`}
                                  />
                                )}
                              </div>
                            </div>

                            {/* Reactions & Hover Actions */}
                            <div
                              className={`mt-1 flex flex-wrap items-center gap-1.5 ${
                                isMine ? "justify-end" : "justify-start"
                              }`}
                            >
                              {reactionEntries.map(([emoji, users]) => {
                                const reactedByMe = users.includes(user.id);
                                return (
                                  <motion.button
                                    key={emoji}
                                    type="button"
                                    whileTap={{ scale: 0.86 }}
                                    onClick={() => handleReaction(m.id, emoji)}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] transition-colors ${
                                      reactedByMe
                                        ? "border-accent/40 bg-accent-soft text-accent font-medium"
                                        : "border-rule bg-surface text-ink hover:bg-panel"
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    <span className="tabular-nums">{users.length}</span>
                                  </motion.button>
                                );
                              })}

                              <Popover.Root>
                                <Popover.Trigger asChild>
                                  <button
                                    type="button"
                                    disabled={m.id.startsWith("opt-")}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-transparent text-muted transition-colors hover:border-rule hover:bg-surface hover:text-ink disabled:opacity-40"
                                    aria-label="Add emoji reaction"
                                    title="React"
                                  >
                                    <SmilePlus className="h-3.5 w-3.5" />
                                  </button>
                                </Popover.Trigger>
                                <Popover.Portal>
                                  <Popover.Content
                                    side="top"
                                    sideOffset={4}
                                    className="z-50 flex flex-wrap gap-1 rounded-[12px] border border-rule-strong bg-surface p-1.5 shadow-modal"
                                  >
                                    {QUICK_EMOJIS.map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => handleReaction(m.id, emoji)}
                                        className="rounded-[8px] px-2 py-1 text-[15px] transition-transform hover:scale-110 hover:bg-panel active:scale-95"
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </Popover.Content>
                                </Popover.Portal>
                              </Popover.Root>

                              <div className="hidden items-center gap-0.5 rounded-[10px] border border-rule bg-surface p-0.5 shadow-sm group-hover:inline-flex">
                                {FAST_REACT_BAR.map((emoji) => (
                                  <motion.button
                                    key={emoji}
                                    type="button"
                                    whileTap={{ scale: 0.85 }}
                                    onClick={() => handleReaction(m.id, emoji)}
                                    className="rounded-[6px] px-1.5 py-0.5 text-[12px] transition-transform hover:scale-110 hover:bg-panel"
                                    title={`React ${emoji}`}
                                  >
                                    {emoji}
                                  </motion.button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyTarget(m);
                                    inputRef.current?.focus();
                                  }}
                                  className="rounded-[6px] p-1 text-muted hover:bg-panel hover:text-ink"
                                  title="Reply"
                                >
                                  <Reply className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePin(m.id)}
                                  className="rounded-[6px] p-1 text-muted hover:bg-panel hover:text-ink"
                                  title={m.is_pinned ? "Unpin" : "Pin message"}
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyMessageText(m)}
                                  className="rounded-[6px] p-1 text-muted hover:bg-panel hover:text-ink"
                                  title="Copy text"
                                >
                                  {copiedId === m.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMsg(m);
                                      setEditDraft(m.body);
                                    }}
                                    className="rounded-[6px] p-1 text-muted hover:bg-panel hover:text-ink"
                                    title="Edit message"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {(isMine || user.role_id === "team_lead") && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(m)}
                                    className="rounded-[6px] p-1 text-muted hover:bg-crimson-soft hover:text-crimson"
                                    title="Delete message"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    </React.Fragment>
                  );
                })}
              </AnimatePresence>
            )}
          </div>

          {/* Scroll-to-latest Floating Button */}
          <AnimatePresence>
            {showScrollBtn && (
              <motion.button
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                type="button"
                onClick={() => {
                  isNearBottomRef.current = true;
                  scrollToBottom("smooth");
                }}
                className="absolute bottom-24 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-rule bg-surface px-3 py-1.5 text-[12px] font-medium text-ink shadow-elevated hover:bg-panel"
              >
                <ArrowDown className="h-3.5 w-3.5 text-accent" />
                <span>Latest messages</span>
              </motion.button>
            )}
          </AnimatePresence>

          {/* Typing Indicator */}
          {activeTypingList.length > 0 && (
            <div className="px-5 pb-1 text-[12px] text-muted">
              {activeTypingList.join(", ")} {activeTypingList.length === 1 ? "is" : "are"} typing…
            </div>
          )}

          {/* Floating Clean Elevated Composer (No glassmorphism) */}
          <div className="p-3 pt-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitMessage();
              }}
              className="rounded-[16px] border border-rule bg-surface p-2.5 shadow-elevated space-y-2"
            >
              {replyTarget && (
                <div className="flex items-center justify-between gap-2 rounded-[10px] bg-panel px-3 py-2 text-[12px]">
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

              {attachment && (
                <div className="flex items-center justify-between gap-2 rounded-[10px] border border-rule bg-canvas px-3 py-2 text-[12px]">
                  <span className="truncate font-medium text-ink">
                    Attachment: {attachment.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-muted hover:text-crimson"
                    aria-label="Remove attachment"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {showLinkInput && (
                <div className="flex items-center gap-2 rounded-[10px] bg-canvas px-3 py-1.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <input
                    value={refUrl}
                    onChange={(e) => setRefUrl(e.target.value)}
                    placeholder="Paste reel, Google Drive, or Shopify link…"
                    className="w-full bg-transparent text-[12.5px] outline-none"
                  />
                </div>
              )}

              <div className="flex items-end gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.txt,.csv,.xlsx"
                  className="hidden"
                  onChange={(e) => handleFileSelection(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-panel hover:text-ink"
                  aria-label="Attach file or image"
                  title="Attach file or image"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-panel hover:text-ink"
                      aria-label="Emoji picker"
                      title="Insert emoji"
                    >
                      <Smile className="h-4 w-4" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      side="top"
                      align="start"
                      sideOffset={8}
                      className="z-50 flex flex-wrap gap-1 rounded-[14px] border border-rule bg-surface p-2 shadow-modal max-w-[240px]"
                    >
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => insertText(em)}
                          className="rounded-[8px] p-1.5 text-[16px] hover:bg-panel"
                        >
                          {em}
                        </button>
                      ))}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-panel hover:text-ink"
                      aria-label="Mention teammate"
                      title="Mention @teammate"
                    >
                      <AtSign className="h-4 w-4" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      side="top"
                      align="start"
                      sideOffset={8}
                      className="z-50 flex flex-col gap-1 rounded-[14px] border border-rule bg-surface p-1.5 shadow-modal min-w-[200px]"
                    >
                      {profiles.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => insertText(`@${p.full_name}`)}
                          className="flex items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left text-[12px] hover:bg-panel"
                        >
                          <span className="font-medium text-ink">{p.full_name}</span>
                          <span className="text-[11px] text-muted">{p.job_title}</span>
                        </button>
                      ))}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <button
                  type="button"
                  onClick={() => setShowLinkInput((v) => !v)}
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] transition-colors ${
                    showLinkInput || refUrl
                      ? "bg-accent-soft text-accent"
                      : "text-muted hover:bg-panel hover:text-ink"
                  }`}
                  aria-label="Attach reference link"
                  title="Attach URL"
                >
                  <Link2 className="h-4 w-4" />
                </button>

                <textarea
                  ref={inputRef}
                  rows={1}
                  value={body}
                  onChange={(e) => {
                    setBody(e.target.value);
                    broadcastRef.current?.sendTyping();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitMessage();
                    }
                  }}
                  placeholder="Write a message to your team…"
                  className="min-h-[36px] max-h-[120px] flex-1 resize-none bg-transparent px-2 py-2 text-[13.5px] text-ink outline-none placeholder:text-subtle"
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!body.trim() && !attachment}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </Button>
              </div>
            </form>
          </div>
        </section>
      </div>

      {/* Inline Edit Modal */}
      <Dialog.Root open={Boolean(editingMsg)} onOpenChange={(v) => !v && setEditingMsg(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
            <Dialog.Title className="text-[16px] font-semibold">Edit Message</Dialog.Title>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <textarea
                rows={3}
                required
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full rounded-[12px] border border-rule-strong bg-canvas p-3 text-[13px] outline-none focus:border-accent"
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditingMsg(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Changes
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Accessible Delete Confirmation Modal */}
      <Dialog.Root open={Boolean(deleteTarget)} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
            <Dialog.Title className="text-[16px] font-semibold">Delete Message?</Dialog.Title>
            <p className="mt-2 text-[13px] text-muted">
              This will permanently remove the message for everyone in this conversation.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={confirmDeleteMessage}>
                Delete
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
