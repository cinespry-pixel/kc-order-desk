"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bot,
  Copy,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import type { UserRole } from "@/lib/types";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
}

const QUICK_PROMPTS = [
  "Give me a full project & fulfillment health report",
  "Why are orders overdue, unfulfilled, or on hold?",
  "Analyze staff productivity, creative tasks & content studio",
  "Analyze marketing ROI, inbox pending & integrations",
  "Which AI model is best and free for KC Live AI?",
];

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
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeEngine, setActiveEngine] = useState<string>(
    "Google Gemini 2.5 Flash (Free Tier) / Built-in Real-Data Engine"
  );
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns, open]);

  async function askAi(question: string) {
    const clean = question.trim();
    if (!clean || loading) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: clean,
          currentPath: pathname,
          history: nextHistory.slice(-10).map((t) => ({
            role: t.role,
            content: t.content,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Live AI request failed");

      if (json.engine) setActiveEngine(json.engine);
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.reply || "No response generated.",
          engine: json.engine,
        },
      ]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Live AI failed", {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  async function copyReply(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast("Copied AI analysis", { variant: "success" });
    } catch {
      pushToast("Copy failed", { variant: "info" });
    }
  }

  const canConfigureKeys =
    userRole === "team_lead" || userRole === "ecommerce_manager";

  return (
    <>
      {/* Floating Launcher Button (bottom right, above mobile nav on phones) */}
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

      {/* Slide-Over Analyst Drawer */}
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
              className="relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-rule bg-surface shadow-elevated"
            >
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-2 border-b border-rule px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
                      <Bot className="h-4 w-4" />
                    </div>
                    <h2 className="text-[14.5px] font-semibold text-ink">
                      KC Live AI Analyst
                    </h2>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted">
                    Engine: {activeEngine}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canConfigureKeys && (
                    <Link
                      href="/marketing/settings"
                      onClick={() => onOpenChange(false)}
                      title="Configure free Gemini or Groq API Key"
                      className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-rule bg-panel px-2 text-[11.5px] font-medium text-ink hover:bg-panel-hover"
                    >
                      <Settings className="h-3.5 w-3.5 text-muted" />
                      <span>Free AI Key</span>
                    </Link>
                  )}
                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTurns([])}
                      title="Clear conversation"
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

              {/* Conversation Body */}
              <div className="flex-1 space-y-3.5 overflow-y-auto bg-canvas/40 p-4">
                {turns.length === 0 ? (
                  <div className="space-y-4">
                    <div className="rounded-[12px] border border-rule bg-surface p-3.5 text-[12.5px] leading-relaxed text-muted">
                      <p className="font-semibold text-ink">
                        Full Project &amp; Real-Time Reports Analyst
                      </p>
                      <p className="mt-1">
                        Ask anything about live Shopify orders, overdue fulfillment risks, revenue &amp; AOV, staff workloads, creative tasks, or Marketing OS metrics. Works immediately with your live workspace data, or plug in a{" "}
                        <strong className="text-ink">free Google Gemini / Groq key</strong>{" "}
                        in Marketing Settings for natural-language LLM Q&amp;A.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Quick Project &amp; Report Queries
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {QUICK_PROMPTS.map((q) => (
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
                        className={`flex flex-col ${
                          t.role === "user" ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[92%] rounded-[12px] border px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                            t.role === "user"
                              ? "border-accent/25 bg-accent-soft text-ink"
                              : "border-rule bg-surface text-ink"
                          }`}
                        >
                          <div className="whitespace-pre-wrap">{t.content}</div>
                          {t.role === "assistant" && (
                            <div className="mt-2 flex items-center justify-between gap-2 border-t border-rule pt-1.5 text-[10.5px] text-muted">
                              <span className="truncate">{t.engine}</span>
                              <button
                                type="button"
                                onClick={() => copyReply(t.content)}
                                className="inline-flex items-center gap-1 hover:text-ink"
                              >
                                <Copy className="h-3 w-3" />
                                Copy
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && (
                      <div className="rounded-[12px] border border-rule bg-surface px-3.5 py-2.5 text-[12.5px] text-muted">
                        Analyzing live project &amp; report telemetry…
                      </div>
                    )}
                    <div ref={endRef} />
                  </>
                )}
              </div>

              {/* Input Bar */}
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
                    placeholder="Ask anything about orders, reports, team, or AI..."
                    className="min-h-[42px] flex-1 resize-none rounded-[10px] border border-rule bg-panel/60 px-3 py-2 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Send question to KC Live AI"
                    className="inline-flex h-[42px] items-center justify-center rounded-[10px] bg-accent px-3.5 text-[12.5px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
