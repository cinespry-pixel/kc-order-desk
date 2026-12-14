"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Archive,
  ArrowUpRight,
  Bot,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  EyeOff,
  FilePlus2,
  Lightbulb,
  Menu,
  MessageSquarePlus,
  Mic,
  Pin,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  AiActionPreview,
  AiConversationRecord,
  AiPersonalityMode,
  AiProactiveInsight,
  AiSourceReference,
  AiStoredMessage,
  AiToolExecutionTrace,
  AiUserMemoryRecord,
  AiUserPreferences,
} from "@/lib/ai/types";
import type { UserRole } from "@/lib/types";
import { Button, PageTransition } from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { MarkdownRenderer } from "./markdown-renderer";

const PERSONALITY_OPTIONS: Array<{ id: AiPersonalityMode; label: string }> = [
  { id: "auto_adaptive", label: "Auto Adaptive" },
  { id: "friendly_companion", label: "Friendly Companion" },
  { id: "professional_executive", label: "Professional Executive" },
  { id: "business_analyst", label: "Business Analyst" },
  { id: "marketing_strategist", label: "Marketing Strategist" },
  { id: "technical_expert", label: "Technical Expert" },
  { id: "creative_partner", label: "Creative Partner" },
];

const STARTER_CARDS = [
  {
    title: "Morning Briefing",
    prompt: "Give me my personalized Morning Briefing across KC Workspace",
  },
  {
    title: "Tanglish Casual Check",
    prompt: "Macha iniku namma orders epdi poguthu?",
  },
  {
    title: "Deep Bottleneck Analysis",
    prompt: "Why is order processing slow today? Compare overdue orders, hold reasons, and workload",
  },
  {
    title: "General Knowledge",
    prompt: "What is the difference between RAM and VRAM?",
  },
];

export function AiWorkspaceView({
  initialConversations,
  initialInsights,
  initialMemories,
  initialPrefs,
  initialFromPath,
  activeEngineLabel,
  userRole,
  userName,
}: {
  initialConversations: AiConversationRecord[];
  initialInsights: AiProactiveInsight[];
  initialMemories: AiUserMemoryRecord[];
  initialPrefs: AiUserPreferences;
  initialFromPath?: string;
  activeEngineLabel?: string;
  userRole: UserRole;
  userName: string;
}) {
  const { pushToast } = useToast();
  const [conversations, setConversations] =
    useState<AiConversationRecord[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversations[0]?.id || null
  );
  const [messages, setMessages] = useState<AiStoredMessage[]>([]);
  const [loadingConv, setLoadingConv] = useState<boolean>(
    Boolean(initialConversations[0]?.id)
  );
  const [insights, setInsights] = useState<AiProactiveInsight[]>(initialInsights);
  const [memories, setMemories] = useState<AiUserMemoryRecord[]>(initialMemories);
  const [prefs, setPrefs] = useState<AiUserPreferences>(initialPrefs);

  const [isTemporary, setIsTemporary] = useState(false);
  const [searchChats, setSearchChats] = useState("");
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [memoryDrawerOpen, setMemoryDrawerOpen] = useState(false);
  const [newMemKey, setNewMemKey] = useState("");
  const [newMemContent, setNewMemContent] = useState("");

  const [input, setInput] = useState("");
  const [attachedNote, setAttachedNote] = useState("");
  const [attachedImage, setAttachedImage] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [activityLabel, setActivityLabel] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [streamingTraces, setStreamingTraces] = useState<AiToolExecutionTrace[]>([]);
  const [expandedSourcesIds, setExpandedSourcesIds] = useState<Record<string, boolean>>({});
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const skipNextConvLoadRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeConvId || isTemporary) {
      setMessages([]);
      setLoadingConv(false);
      return;
    }
    if (skipNextConvLoadRef.current === activeConvId) {
      skipNextConvLoadRef.current = null;
      setLoadingConv(false);
      return;
    }
    let cancelled = false;
    setLoadingConv(true);
    void (async () => {
      try {
        const res = await fetch(
          `/api/ai/conversations?id=${encodeURIComponent(activeConvId)}`
        );
        const json = await res.json();
        if (!cancelled && res.ok) {
          setMessages(json.messages || []);
        }
      } catch {
        // non-blocking
      } finally {
        if (!cancelled) setLoadingConv(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeConvId, isTemporary]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText, activityLabel]);

  async function refreshConversations(q = searchChats) {
    const res = await fetch(
      `/api/ai/conversations${q ? `?search=${encodeURIComponent(q)}` : ""}`
    );
    const json = await res.json();
    if (res.ok) setConversations(json.conversations || []);
  }

  async function startNewChat(temp = false) {
    setIsTemporary(temp);
    setActiveConvId(null);
    setMessages([]);
    setSidebarOpenMobile(false);
    if (!temp) {
      const res = await fetch("/api/ai/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Conversation" }),
      });
      const json = await res.json();
      if (res.ok && json.conversation) {
        setActiveConvId(json.conversation.id);
        await refreshConversations();
      }
    }
  }

  async function mutateConv(
    id: string,
    action: "rename" | "pin" | "archive" | "delete",
    title?: string
  ) {
    const res = await fetch("/api/ai/conversations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, title }),
    });
    const json = await res.json();
    if (res.ok) {
      setConversations(json.conversations || []);
      if (action === "delete" && activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
    }
  }

  async function sendMessage(rawPrompt: string) {
    const clean = rawPrompt.trim();
    if (!clean || streaming) return;

    const fullPrompt = attachedNote ? `${clean}\n\n[Attached File Content]\n${attachedNote}` : clean;
    const optimisticUser: AiStoredMessage = {
      id: `tmp-u-${Date.now()}`,
      conversation_id: activeConvId || "temp",
      user_id: "me",
      role: "user",
      content: fullPrompt,
      tool_calls: [],
      sources: [],
      follow_ups: [],
      tokens_in: 0,
      tokens_out: 0,
      latency_ms: 0,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUser]);
    const imageToSend = attachedImage
      ? { mimeType: attachedImage.mimeType, base64Data: attachedImage.base64Data }
      : null;
    setInput("");
    setAttachedNote("");
    setAttachedImage(null);
    setStreaming(true);
    setStreamingText("");
    setStreamingTraces([]);
    setActivityLabel("Connecting to Google Gemini…");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: fullPrompt,
          conversationId: isTemporary ? undefined : activeConvId || undefined,
          isTemporary,
          currentPath: initialFromPath || "/ai",
          imageAttachment: imageToSend,
          personalityOverride: prefs.preferred_personality,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Failed to connect to KC Live AI");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const chunk of events) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as {
              type: string;
              text?: string;
              delta?: string;
              trace?: AiToolExecutionTrace;
              result?: {
                conversation_id: string;
                reply: string;
                engine: string;
                model: string;
                intent: AiStoredMessage["intent"];
                tool_calls: AiToolExecutionTrace[];
                sources: AiSourceReference[];
                action_preview: AiActionPreview | null;
                follow_ups: string[];
                tokens_in: number;
                tokens_out: number;
                latency_ms: number;
              };
              error?: string;
            };
            if (payload.type === "activity" && payload.text) {
              setActivityLabel(payload.text);
            } else if (payload.type === "tool_trace" && payload.trace) {
              setStreamingTraces((prev) => [...prev, payload.trace!]);
            } else if (payload.type === "delta" && payload.delta) {
              accumulated += payload.delta;
              setStreamingText(accumulated);
              setActivityLabel(null);
            } else if (payload.type === "done" && payload.result) {
              const r = payload.result;
              if (!isTemporary && !activeConvId && r.conversation_id) {
                skipNextConvLoadRef.current = r.conversation_id;
                setActiveConvId(r.conversation_id);
              }
              const assistantMsg: AiStoredMessage = {
                id: `a-${Date.now()}`,
                conversation_id: r.conversation_id,
                user_id: "me",
                role: "assistant",
                content: r.reply,
                engine: r.engine,
                model: r.model,
                intent: r.intent,
                tool_calls: r.tool_calls || [],
                sources: r.sources || [],
                action_preview: r.action_preview,
                follow_ups: r.follow_ups || [],
                tokens_in: r.tokens_in,
                tokens_out: r.tokens_out,
                latency_ms: r.latency_ms,
                created_at: new Date().toISOString(),
              };
              setMessages((prev) => [...prev, assistantMsg]);
              setStreamingText("");
              setActivityLabel(null);
              if (!isTemporary) void refreshConversations();
              if (prefs.tts_enabled && typeof window !== "undefined" && "speechSynthesis" in window) {
                const utter = new SpeechSynthesisUtterance(r.reply.slice(0, 400));
                window.speechSynthesis.speak(utter);
              }
            } else if (payload.type === "error") {
              throw new Error(payload.error || "Stream failed");
            }
          } catch (innerErr) {
            if (innerErr instanceof Error && innerErr.message !== "Unexpected end of JSON input") {
              pushToast(innerErr.message, { variant: "error" });
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
      }
    } finally {
      setStreaming(false);
      setActivityLabel(null);
      abortRef.current = null;
    }
  }

  async function handleActionDecision(
    msgId: string,
    preview: AiActionPreview,
    decision: "confirm" | "reject"
  ) {
    try {
      const res = await fetch("/api/ai/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action_type: preview.action_type,
          payload: preview.payload,
          decision,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.action_preview
            ? {
                ...m,
                action_preview: {
                  ...m.action_preview,
                  status: decision === "confirm" ? "confirmed" : "rejected",
                },
              }
            : m
        )
      );
      pushToast(
        decision === "confirm" ? "Workspace action executed" : "Action cancelled",
        { variant: decision === "confirm" ? "success" : "info" }
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action blocked", { variant: "error" });
    }
  }

  async function handleFileAttach(file: File | undefined) {
    if (!file) return;
    if (file.type.startsWith("image/")) {
      if (file.size > 2_500_000) {
        pushToast("Attach image under 2.5 MB", { variant: "error" });
        return;
      }
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      const base64Data = btoa(bin);
      setAttachedImage({ name: file.name, mimeType: file.type, base64Data });
      pushToast(`Attached image "${file.name}" for Gemini multimodal`, { variant: "success" });
      return;
    }
    if (file.size > 400_000) {
      pushToast("Attach text/CSV/JSON snippet under 400 KB", { variant: "error" });
      return;
    }
    const text = await file.text();
    setAttachedNote(text.slice(0, 4000));
    pushToast(`Attached "${file.name}" to prompt`, { variant: "success" });
  }

  function startVoiceDictation() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as { webkitSpeechRecognition?: new () => unknown; SpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      pushToast("Voice dictation not supported in this browser", { variant: "info" });
      return;
    }
    const rec = new SpeechRec() as {
      lang: string;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      start: () => void;
    };
    rec.lang = "en-IN";
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      if (transcript) setInput((prev) => `${prev} ${transcript}`.trim());
    };
    rec.start();
  }

  async function saveMemoryRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemKey.trim() || !newMemContent.trim()) return;
    const res = await fetch("/api/ai/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_memory",
        memory_key: newMemKey.trim(),
        content: newMemContent.trim(),
        category: "fact",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMemories(json.memories || []);
      setNewMemKey("");
      setNewMemContent("");
      pushToast("Saved personal AI memory", { variant: "success" });
    }
  }

  async function updatePrefs(patch: Partial<AiUserPreferences>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await fetch("/api/ai/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_preferences", preferences: patch }),
    });
  }

  async function mutateInsight(id: string, status: "dismissed" | "snoozed") {
    const res = await fetch("/api/ai/insights", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json();
    if (res.ok) setInsights(json.insights || []);
  }

  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <div className="flex h-[calc(100vh-140px)] min-h-[600px] overflow-hidden rounded-[16px] border border-rule bg-surface shadow-card">
        {/* LEFT CONVERSATION SIDEBAR */}
        <aside
          className={`${
            sidebarOpenMobile ? "fixed inset-y-0 left-0 z-50 flex w-72 shadow-elevated" : "hidden lg:flex w-72"
          } flex-col border-r border-rule bg-panel/40`}
        >
          <div className="space-y-2 border-b border-rule p-3">
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={() => startNewChat(false)}
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                New Chat
              </Button>
              <Button
                variant={isTemporary ? "danger" : "secondary"}
                size="sm"
                title="Temporary Chat (not saved to history)"
                onClick={() => startNewChat(!isTemporary)}
              >
                <EyeOff className="h-3.5 w-3.5" />
              </Button>
              <button
                type="button"
                onClick={() => setSidebarOpenMobile(false)}
                className="lg:hidden p-1 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                value={searchChats}
                onChange={(e) => {
                  setSearchChats(e.target.value);
                  void refreshConversations(e.target.value);
                }}
                placeholder="Search my chats..."
                className="h-8.5 w-full rounded-[9px] border border-rule bg-surface pl-8 pr-2.5 text-[12px] text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {conversations.length === 0 ? (
              <p className="px-3 py-6 text-center text-[12px] text-muted">
                Start a conversation below — chats stay strictly private to your account.
              </p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center justify-between gap-1 rounded-[10px] px-2.5 py-2 text-[12.5px] transition-colors ${
                    activeConvId === c.id && !isTemporary
                      ? "bg-accent-soft font-semibold text-accent"
                      : "text-ink hover:bg-panel"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsTemporary(false);
                      setActiveConvId(c.id);
                      setSidebarOpenMobile(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {c.is_pinned && <Pin className="h-3 w-3 shrink-0 text-amber" />}
                    <span className="truncate">{c.title}</span>
                  </button>
                  <div className="hidden items-center gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      title="Pin chat"
                      onClick={() => mutateConv(c.id, "pin")}
                      className="p-1 text-muted hover:text-ink"
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Archive chat"
                      onClick={() => mutateConv(c.id, "archive")}
                      className="p-1 text-muted hover:text-ink"
                    >
                      <Archive className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete chat"
                      onClick={() => mutateConv(c.id, "delete")}
                      className="p-1 text-muted hover:text-crimson"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1.5 border-t border-rule p-3">
            <Button
              variant="subtle"
              size="sm"
              className="w-full justify-start"
              onClick={() => setMemoryDrawerOpen(true)}
            >
              <Brain className="h-3.5 w-3.5 text-accent" />
              My AI Memory &amp; Tone ({memories.length})
            </Button>
            <Link href="/ai-studio" className="block">
              <Button variant="subtle" size="sm" className="w-full justify-start">
                <Settings className="h-3.5 w-3.5 text-muted" />
                AI Engine, RAG &amp; Studio
              </Button>
            </Link>
          </div>
        </aside>

        {/* MAIN CONVERSATION WORKSPACE */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpenMobile(true)}
                className="lg:hidden rounded-[8px] border border-rule p-1.5 text-muted hover:text-ink"
                aria-label="Open chat history"
              >
                <Menu className="h-4 w-4" />
              </button>
              <Bot className="h-4 w-4 text-accent" />
              <span className="text-[13.5px] font-semibold text-ink">
                KC Live AI Workspace
              </span>
              {activeEngineLabel && (
                <span className="hidden md:inline-block rounded-[6px] border border-rule bg-panel/60 px-2 py-0.5 text-[11px] font-medium text-muted">
                  {activeEngineLabel}
                </span>
              )}
              {isTemporary && (
                <span className="rounded-[6px] border border-amber/30 bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber">
                  Temporary Chat
                </span>
              )}
              {initialFromPath && (
                <span className="hidden sm:inline-block rounded-[6px] border border-rule bg-panel px-2 py-0.5 text-[11px] text-muted">
                  Ask Page: {initialFromPath}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="AI Personality Mode"
                value={prefs.preferred_personality}
                onChange={(e) =>
                  updatePrefs({
                    preferred_personality: e.target.value as AiPersonalityMode,
                  })
                }
                className="h-8 rounded-[8px] border border-rule bg-panel/60 px-2 text-[12px] text-ink"
              >
                {PERSONALITY_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              {activeConvId && !isTemporary && (
                <a href={`/api/ai/conversations?id=${encodeURIComponent(activeConvId)}&export=md`}>
                  <Button variant="ghost" size="sm" title="Export chat Markdown">
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </a>
              )}
            </div>
          </div>

          {/* Scrollable Messages & Insights */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-canvas/35 p-4 sm:p-6">
            {messages.length === 0 && !streaming && !loadingConv && (
              <div className="mx-auto max-w-3xl space-y-5 py-4">
                <div className="space-y-1">
                  <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    Vanakkam {userName.split(" ")[0]} — ask anything or inspect live KC telemetry
                  </h2>
                  <p className="text-[13px] text-muted">
                    Chat casually in English, Tamil, Tanglish, Hindi, or Hinglish, ask general questions, or run real-time multi-tool business &amp; marketing analysis.
                  </p>
                </div>

                {/* Proactive Insights Center */}
                {insights.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <Lightbulb className="h-3.5 w-3.5 text-amber" />
                      Proactive Workspace Intelligence ({insights.length})
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {insights.slice(0, 4).map((ins) => (
                        <div
                          key={ins.id}
                          className="rounded-[12px] border border-rule bg-surface p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[12.5px] font-semibold text-ink">
                              {ins.title}
                            </p>
                            <span
                              className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                ins.severity === "critical"
                                  ? "bg-crimson-soft text-crimson"
                                  : ins.severity === "warning"
                                    ? "bg-amber-soft text-amber"
                                    : "bg-emerald-soft text-emerald"
                              }`}
                            >
                              {ins.severity}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] text-muted">{ins.detail}</p>
                          <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => sendMessage(`Investigate insight: ${ins.title}`)}
                              className="font-medium text-accent hover:underline"
                            >
                              Ask AI
                            </button>
                            <Link href={ins.target_route} className="text-muted hover:text-ink">
                              Open Page →
                            </Link>
                            <button
                              type="button"
                              onClick={() => mutateInsight(ins.id, "snoozed")}
                              className="ml-auto text-muted hover:text-ink"
                            >
                              Snooze
                            </button>
                            <button
                              type="button"
                              onClick={() => mutateInsight(ins.id, "dismissed")}
                              className="text-muted hover:text-crimson"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Starter Prompt Cards */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_CARDS.map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => sendMessage(card.prompt)}
                      className="rounded-[12px] border border-rule bg-surface p-3.5 text-left transition-colors hover:border-accent"
                    >
                      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                        <Sparkles className="h-3.5 w-3.5 text-accent" />
                        {card.title}
                      </div>
                      <p className="mt-1 text-[12px] text-muted">{card.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Rendered Messages */}
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const showSources = Boolean(expandedSourcesIds[msg.id]);

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-[14px] border px-4 py-3 ${
                        isUser
                          ? "border-accent/20 bg-accent-soft text-ink"
                          : "border-rule bg-surface text-ink shadow-sm"
                      }`}
                    >
                      {editingMsgId === msg.id ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="w-full rounded-[8px] border border-rule bg-surface p-2 text-[12.5px]"
                          />
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingMsgId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                const txt = editingMsgText.trim();
                                setEditingMsgId(null);
                                if (txt) void sendMessage(txt);
                              }}
                            >
                              Resend
                            </Button>
                          </div>
                        </div>
                      ) : isUser ? (
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                          {msg.content}
                        </p>
                      ) : (
                        <MarkdownRenderer content={msg.content} />
                      )}

                      {/* Pending Workspace Action Confirmation Card */}
                      {msg.action_preview && (
                        <div className="mt-3 rounded-[11px] border border-accent/25 bg-panel/60 p-3 text-[12px]">
                          <p className="font-semibold text-ink">
                            Action Preview: {msg.action_preview.title}
                          </p>
                          <p className="mt-0.5 text-muted">{msg.action_preview.description}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {msg.action_preview.status === "pending_confirmation" ? (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() =>
                                    handleActionDecision(msg.id, msg.action_preview!, "confirm")
                                  }
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Confirm &amp; Execute
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    handleActionDecision(msg.id, msg.action_preview!, "reject")
                                  }
                                >
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 font-medium text-emerald">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {msg.action_preview.status === "confirmed"
                                  ? "Executed & audited"
                                  : "Cancelled"}
                                {msg.action_preview.result_url && (
                                  <Link
                                    href={msg.action_preview.result_url}
                                    className="inline-flex items-center text-accent underline"
                                  >
                                    Open <ArrowUpRight className="h-3 w-3" />
                                  </Link>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Metadata, Tool Sources & Message Controls */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2 text-[11px] text-muted">
                        <span className="truncate">
                          {isUser
                            ? "You"
                            : `${msg.engine || "KC Live AI"} · ${msg.latency_ms}ms`}
                        </span>
                        <div className="flex items-center gap-2">
                          {isUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.content);
                              }}
                              className="inline-flex items-center gap-1 hover:text-ink"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                          )}
                          {!isUser && (msg.tool_calls?.length > 0 || msg.sources?.length > 0) && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSourcesIds((s) => ({
                                  ...s,
                                  [msg.id]: !s[msg.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 hover:text-ink"
                            >
                              {showSources ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                              Sources ({msg.tool_calls.length} tools)
                            </button>
                          )}
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(msg.content);
                                pushToast("Copied reply", { variant: "success" });
                              }}
                              className="inline-flex items-center gap-1 hover:text-ink"
                            >
                              <Copy className="h-3 w-3" /> Copy
                            </button>
                          )}
                          {!isUser && typeof window !== "undefined" && "speechSynthesis" in window && (
                            <button
                              type="button"
                              title="Read aloud"
                              onClick={() =>
                                window.speechSynthesis.speak(
                                  new SpeechSynthesisUtterance(msg.content.slice(0, 500))
                                )
                              }
                              className="inline-flex items-center gap-1 hover:text-ink"
                            >
                              <Volume2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {showSources && !isUser && (
                        <div className="mt-2 space-y-1 rounded-[8px] border border-rule bg-panel/50 p-2.5 text-[11px]">
                          {msg.tool_calls.map((tc, ti) => (
                            <div key={ti} className="flex justify-between gap-2 text-muted">
                              <span className="font-mono text-ink">{tc.name}</span>
                              <span>
                                {tc.summary} ({tc.duration_ms}ms)
                              </span>
                            </div>
                          ))}
                          {msg.sources
                            .filter((s) => s.type !== "tool")
                            .map((sr, si) => (
                              <div key={si} className="text-muted">
                                • {sr.title}: {sr.detail}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    {!isUser && msg.follow_ups?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.follow_ups.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => sendMessage(f)}
                            className="rounded-full border border-rule bg-surface px-2.5 py-1 text-[11px] font-medium text-muted hover:border-accent hover:text-accent"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Live Streaming Bubble & Real Tool Activity */}
              {streaming && (
                <div className="rounded-[14px] border border-rule bg-surface p-4 shadow-sm">
                  {activityLabel && (
                    <div className="mb-2 flex items-center gap-2 text-[12px] font-medium text-accent">
                      <Activity className="h-3.5 w-3.5 animate-pulse" />
                      <span>{activityLabel}</span>
                    </div>
                  )}
                  {streamingTraces.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5 text-[11px] text-muted">
                      {streamingTraces.map((tr, i) => (
                        <span
                          key={i}
                          className="rounded-[6px] border border-rule bg-panel px-2 py-0.5"
                        >
                          ✓ {tr.source} ({tr.duration_ms}ms)
                        </span>
                      ))}
                    </div>
                  )}
                  {streamingText ? (
                    <MarkdownRenderer content={streamingText} />
                  ) : (
                    <p className="text-[12.5px] text-muted">Generating response…</p>
                  )}
                </div>
              )}

              {!streaming && lastUserMsg && messages.length > 0 && (
                <div className="flex justify-start">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => sendMessage(lastUserMsg.content)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate last answer
                  </Button>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Floating Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="border-t border-rule bg-surface p-3.5"
          >
            {(attachedNote || attachedImage) && (
              <div className="mb-2 flex items-center justify-between rounded-[8px] border border-rule bg-panel px-3 py-1.5 text-[11.5px] text-ink">
                <span className="truncate">
                  {attachedImage
                    ? `Attached image: ${attachedImage.name}`
                    : `Attached context (${attachedNote.length} chars)`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachedNote("");
                    setAttachedImage(null);
                  }}
                >
                  <X className="h-3.5 w-3.5 text-muted hover:text-crimson" />
                </button>
              </div>
            )}
            <div className="mx-auto flex max-w-3xl items-end gap-2">
              <label
                title="Attach image or TXT/CSV/JSON/MD file"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-rule bg-panel/60 text-muted hover:text-ink"
              >
                <FilePlus2 className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*,.txt,.md,.csv,.json"
                  className="hidden"
                  onChange={(e) => handleFileAttach(e.target.files?.[0])}
                />
              </label>
              <button
                type="button"
                onClick={startVoiceDictation}
                title="Voice dictation"
                aria-label="Voice input"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-panel/60 text-muted hover:text-ink"
              >
                <Mic className="h-4 w-4" />
              </button>
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="Message KC Live AI (English, Tamil, Tanglish, Hindi, Hinglish)..."
                className="min-h-[42px] flex-1 resize-none rounded-[10px] border border-rule bg-panel/60 px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
              />
              {streaming ? (
                <Button
                  type="button"
                  variant="danger"
                  size="lg"
                  onClick={() => abortRef.current?.abort()}
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={!input.trim()}
                  aria-label="Send prompt"
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Personal Memory & Preferences Modal */}
      {memoryDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-[16px] border border-rule bg-surface p-5 shadow-elevated">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  Personal AI Memory &amp; Style ({userName})
                </h3>
                <p className="text-[11.5px] text-muted">
                  Strictly private to your account — never visible to other employees.
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setMemoryDrawerOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-[12px]">
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={prefs.memory_enabled}
                    onChange={(e) => updatePrefs({ memory_enabled: e.target.checked })}
                    className="h-4 w-4 accent-accent"
                  />
                  Remember my preferences
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={prefs.tts_enabled}
                    onChange={(e) => updatePrefs({ tts_enabled: e.target.checked })}
                    className="h-4 w-4 accent-accent"
                  />
                  Read replies aloud (TTS)
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11.5px] font-medium text-muted">Language</label>
                  <select
                    value={prefs.preferred_language}
                    onChange={(e) =>
                      updatePrefs({
                        preferred_language: e.target.value as AiUserPreferences["preferred_language"],
                      })
                    }
                    className="mt-1 h-9 w-full rounded-[8px] border border-rule bg-panel px-2.5 text-[12.5px] text-ink"
                  >
                    <option value="auto_match">Auto Detect</option>
                    <option value="english">English</option>
                    <option value="tamil">Tamil</option>
                    <option value="tanglish">Tanglish</option>
                    <option value="hindi">Hindi</option>
                    <option value="hinglish">Hinglish</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11.5px] font-medium text-muted">Response Length</label>
                  <select
                    value={prefs.response_length}
                    onChange={(e) =>
                      updatePrefs({
                        response_length: e.target.value as AiUserPreferences["response_length"],
                      })
                    }
                    className="mt-1 h-9 w-full rounded-[8px] border border-rule bg-panel px-2.5 text-[12.5px] text-ink"
                  >
                    <option value="concise">Concise</option>
                    <option value="balanced">Balanced</option>
                    <option value="detailed">Detailed</option>
                  </select>
                </div>
              </div>

              <form onSubmit={saveMemoryRule} className="space-y-2 border-t border-rule pt-3">
                <p className="text-[12px] font-semibold text-ink">Add Remembered Preference / Fact</p>
                <input
                  value={newMemKey}
                  onChange={(e) => setNewMemKey(e.target.value)}
                  placeholder="Key (e.g. morning_focus)"
                  className="h-8.5 w-full rounded-[8px] border border-rule bg-panel px-2.5 text-[12.5px] text-ink"
                />
                <div className="flex gap-2">
                  <input
                    value={newMemContent}
                    onChange={(e) => setNewMemContent(e.target.value)}
                    placeholder="Value (e.g. Highlight overdue sarees first)"
                    className="h-8.5 flex-1 rounded-[8px] border border-rule bg-panel px-2.5 text-[12.5px] text-ink"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    Save
                  </Button>
                </div>
              </form>

              <div className="divide-y divide-rule rounded-[10px] border border-rule">
                {memories.length === 0 ? (
                  <p className="p-3 text-[12px] text-muted">No personal memories stored yet.</p>
                ) : (
                  memories.map((m) => (
                    <div key={m.id} className="flex items-start justify-between gap-2 p-2.5 text-[12px]">
                      <div>
                        <p className="font-semibold text-ink">{m.memory_key}</p>
                        <p className="text-muted">{m.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/ai/memories?id=${encodeURIComponent(m.id)}`, {
                            method: "DELETE",
                          });
                          setMemories((prev) => prev.filter((x) => x.id !== m.id));
                        }}
                        className="text-muted hover:text-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
