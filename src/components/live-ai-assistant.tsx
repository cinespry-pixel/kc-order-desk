"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  Maximize2,
  Minimize2,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/ai/markdown-renderer";
import { useToast } from "@/components/toast-provider";
import type { AiActionPreview, AiToolExecutionTrace } from "@/lib/ai/types";
import type { UserRole } from "@/lib/types";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
  traces?: AiToolExecutionTrace[];
  action_preview?: AiActionPreview | null;
  follow_ups?: string[];
}

function getAskPagePrompts(pathname: string): string[] {
  if (pathname.startsWith("/orders")) {
    return [
      "Summarize current pending, overdue & held orders",
      "Why is order processing slow today?",
    ];
  }
  if (pathname.startsWith("/marketing")) {
    return [
      "Analyze marketing ROI, spend & unanswered inbox threads",
      "Inspect failed marketing API logs or campaign errors",
    ];
  }
  if (pathname.startsWith("/tasks") || pathname.startsWith("/content")) {
    return [
      "Summarize open creative & team tasks",
      "Create a task for Sori Muthu to edit Pongal reel",
    ];
  }
  return [
    "Hi! Tell me about our KC Workspace project",
    "Give me today's Morning Briefing & Business Pulse",
  ];
}

export function LiveAiAssistant({
  open,
  onOpenChange,
  userRole,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole: UserRole;
}) {
  const pathname = usePathname();
  const { pushToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activity, setActivity] = useState<string | null>(null);
  const [streamingReply, setStreamingReply] = useState("");
  const [activeEngine, setActiveEngine] = useState<string>(
    "KC Live AI · Gemini & Groq + 38 Live Tools"
  );
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns, streamingReply, open]);

  async function askAi(question: string) {
    const clean = question.trim();
    if (!clean || loading) return;

    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: "user", content: clean };
    setTurns((prev) => [...prev, userTurn]);
    setInput("");
    setLoading(true);
    setStreamingReply("");
    setActivity("Routing workspace context…");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: clean,
          currentPath: pathname,
          isTemporary: true,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Live AI request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() || "";
        for (const ev of events) {
          const ln = ev.trim();
          if (!ln.startsWith("data:")) continue;
          const payload = JSON.parse(ln.slice(5).trim()) as {
            type: string;
            text?: string;
            delta?: string;
            result?: {
              reply: string;
              engine: string;
              tool_calls: AiToolExecutionTrace[];
              action_preview: AiActionPreview | null;
              follow_ups: string[];
            };
            error?: string;
          };
          if (payload.type === "activity" && payload.text) setActivity(payload.text);
          if (payload.type === "delta" && payload.delta) {
            acc += payload.delta;
            setStreamingReply(acc);
            setActivity(null);
          }
          if (payload.type === "done" && payload.result) {
            setActiveEngine(payload.result.engine);
            setTurns((prev) => [
              ...prev,
              {
                id: `a-${Date.now()}`,
                role: "assistant",
                content: payload.result!.reply,
                engine: payload.result!.engine,
                traces: payload.result!.tool_calls,
                action_preview: payload.result!.action_preview,
                follow_ups: payload.result!.follow_ups,
              },
            ]);
            setStreamingReply("");
            setActivity(null);
          }
          if (payload.type === "error") throw new Error(payload.error || "Stream failed");
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        pushToast(err instanceof Error ? err.message : "Live AI failed", { variant: "error" });
      }
    } finally {
      setLoading(false);
      setActivity(null);
      abortRef.current = null;
    }
  }

  async function decideAction(
    turnId: string,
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
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId && t.action_preview
            ? {
                ...t,
                action_preview: {
                  ...t.action_preview,
                  status: decision === "confirm" ? "confirmed" : "rejected",
                },
              }
            : t
        )
      );
      pushToast(decision === "confirm" ? "Action executed cleanly" : "Action cancelled", {
        variant: decision === "confirm" ? "success" : "info",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Blocked", { variant: "error" });
    }
  }

  const pagePrompts = getAskPagePrompts(pathname);
  const canConfigureKeys = userRole === "team_lead" || userRole === "ecommerce_manager";

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open KC Live AI Analyst"
          className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-[12px] border border-rule-strong bg-surface px-3.5 py-2.5 text-[12.5px] font-semibold text-ink shadow-elevated transition-all hover:border-accent hover:text-accent md:bottom-5 md:right-5"
        >
          <Sparkles className="h-4 w-4 text-accent" />
          <span>KC Live AI</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => onOpenChange(false)}
              className="fixed inset-0 bg-black/40"
            />

            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              aria-label="KC Live AI Project and Reports Analyst"
              className={`relative z-10 flex h-full w-full flex-col border-l border-rule bg-surface shadow-elevated transition-[max-width] duration-200 ${
                expanded ? "max-w-[760px]" : "max-w-[460px]"
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2 border-b border-rule px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
                      <Bot className="h-4 w-4" />
                    </div>
                    <h2 className="text-[14.5px] font-semibold text-ink">KC Live AI Analyst</h2>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted">
                    {activeEngine} · Context: {pathname}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Link
                    href={`/ai?from=${encodeURIComponent(pathname)}`}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-rule bg-panel px-2 text-[11.5px] font-medium text-ink hover:border-accent"
                  >
                    <span>Full Chat</span>
                  </Link>
                  {canConfigureKeys && (
                    <Link
                      href="/ai-studio"
                      onClick={() => onOpenChange(false)}
                      title="API Key & Knowledge Studio"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-rule bg-panel text-muted hover:text-ink"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpanded((e) => !e)}
                    title={expanded ? "Compact drawer" : "Expand side panel"}
                    aria-label="Toggle side panel width"
                    className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                  >
                    {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTurns([])}
                      aria-label="Clear AI chat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    aria-label="Close KC Live AI"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-3.5 overflow-y-auto bg-canvas/40 p-4">
                {turns.length === 0 ? (
                  <div className="space-y-4">
                    <div className="rounded-[12px] border border-rule bg-surface p-3.5 text-[12.5px] leading-relaxed text-muted">
                      <p className="font-semibold text-ink">
                        Ask KC Live AI Anything (English · Tamil · Tanglish · Hindi)
                      </p>
                      <p className="mt-1">
                        Powered by Groq AI &amp; 38 permission-checked live workspace tools. Chat casually, ask general questions, or inspect live orders, team workloads, and reports.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Ask This Page ({pathname})
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {pagePrompts.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => askAi(q)}
                            className="flex items-center gap-2 rounded-[10px] border border-rule bg-surface px-3 py-2 text-left text-[12.5px] font-medium text-ink transition-colors hover:border-accent hover:bg-accent-soft/40"
                          >
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
                            <span>{q}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {turns.map((t) => (
                      <div
                        key={t.id}
                        className={`flex flex-col ${t.role === "user" ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[92%] rounded-[12px] border px-3.5 py-2.5 text-[12.5px] ${
                            t.role === "user"
                              ? "border-accent/25 bg-accent-soft text-ink"
                              : "border-rule bg-surface text-ink"
                          }`}
                        >
                          {t.role === "user" ? (
                            <p className="whitespace-pre-wrap">{t.content}</p>
                          ) : (
                            <MarkdownRenderer content={t.content} />
                          )}

                          {t.action_preview && (
                            <div className="mt-2.5 rounded-[10px] border border-accent/25 bg-panel/60 p-2.5 text-[11.5px]">
                              <p className="font-semibold text-ink">{t.action_preview.title}</p>
                              <p className="text-muted">{t.action_preview.description}</p>
                              {t.action_preview.status === "pending_confirmation" ? (
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => decideAction(t.id, t.action_preview!, "confirm")}
                                    className="rounded-[7px] bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink"
                                  >
                                    Confirm &amp; Execute
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => decideAction(t.id, t.action_preview!, "reject")}
                                    className="rounded-[7px] border border-rule bg-surface px-2.5 py-1 text-[11px] font-medium text-ink"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <p className="mt-1 inline-flex items-center gap-1 font-medium text-emerald">
                                  <CheckCircle2 className="h-3 w-3" /> {t.action_preview.status}
                                </p>
                              )}
                            </div>
                          )}

                          {t.role === "assistant" && (
                            <div className="mt-2 flex items-center justify-between gap-2 border-t border-rule pt-1.5 text-[10.5px] text-muted">
                              <span className="truncate">{t.engine}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(t.content);
                                  pushToast("Copied reply", { variant: "success" });
                                }}
                                className="inline-flex items-center gap-1 hover:text-ink"
                              >
                                <Copy className="h-3 w-3" /> Copy
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && (
                      <div className="rounded-[12px] border border-rule bg-surface px-3.5 py-2.5 text-[12.5px]">
                        {activity && (
                          <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium text-accent">
                            <Activity className="h-3.5 w-3.5 animate-pulse" />
                            <span>{activity}</span>
                          </div>
                        )}
                        {streamingReply ? (
                          <MarkdownRenderer content={streamingReply} />
                        ) : (
                          <span className="text-muted">Analyzing live workspace…</span>
                        )}
                      </div>
                    )}
                    <div ref={endRef} />
                  </>
                )}
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void askAi(input);
                }}
                className="border-t border-rule bg-surface p-3"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void askAi(input);
                      }
                    }}
                    placeholder="Ask anything about orders, reports, team, or general questions..."
                    className="min-h-[42px] flex-1 resize-none rounded-[10px] border border-rule bg-panel/60 px-3 py-2 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                  {loading ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="inline-flex h-[42px] items-center justify-center rounded-[10px] bg-crimson px-3 text-[12px] font-semibold text-white"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      aria-label="Send question to KC Live AI"
                      className="inline-flex h-[42px] items-center justify-center rounded-[10px] bg-accent px-3.5 text-[12.5px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </form>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
