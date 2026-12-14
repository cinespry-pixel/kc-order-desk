"use client";

import React, { useState } from "react";
import { Bot, CheckCircle2, Plus, Send, Sparkles, TrendingUp } from "lucide-react";
import { KcGeminiScanner } from "@/components/ai/kc-gemini-scanner";
import type { UserRole } from "@/lib/types";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";

interface CopilotExchange {
  id: string;
  prompt: string;
  reply: string;
  tools_used: string[];
  suggested_campaign?: {
    name: string;
    channel: "whatsapp" | "email" | "sms";
    body: string;
    subject?: string;
  };
}

const SUGGESTED_PROMPTS = [
  "Create a Pongal campaign for repeat customers",
  "Draft a Tamil WhatsApp campaign for new Kanchipuram sarees",
  "Show all unanswered customer messages",
  "Prepare tomorrow's social media content plan & daily executive brief",
  "Explain why yesterday's campaign failed and show Revenue Radar",
];

export function MarketingCopilotView({ userRole }: { userRole: UserRole }) {
  const { pushToast } = useToast();
  const [prompt, setPrompt] = useState("");
  const [history, setHistory] = useState<CopilotExchange[]>([]);
  const [loading, setLoading] = useState(false);

  const canSaveDraft = userRole !== "managing_director";

  async function submitPrompt(text: string) {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/marketing/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Copilot request failed");
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          prompt: text.trim(),
          reply: json.answer || json.reply || "",
          tools_used: json.usedTools || [],
          suggested_campaign: json.suggestedDraft
            ? {
                name: json.suggestedDraft.title,
                channel: json.suggestedDraft.channel,
                body: json.suggestedDraft.body,
                subject: json.suggestedDraft.subject,
              }
            : undefined,
        },
      ]);
      setPrompt("");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function saveSuggestedCampaign(
    draft: NonNullable<CopilotExchange["suggested_campaign"]>
  ) {
    if (!canSaveDraft) return;
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          channel: draft.channel,
          branch: "All Branches",
          subject: draft.subject || null,
          body: draft.body,
          is_sandbox: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save draft");
      pushToast("Saved Copilot draft to Campaign Manager (Approval required before send)", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Revenue Radar & Executive Brief Engine"
        title="AI Marketing Copilot"
        description="Permission-controlled assistant grounded in live KC CRM, Shopify orders, unanswered inbox threads, and delivery logs. Never launches paid sends without explicit approval."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-8">
          <SectionHeader
            title="Copilot Workspace"
            subtitle="Deterministic & permissioned queries over real business telemetry"
          />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((q) => (
                <Button
                  key={q}
                  variant="subtle"
                  size="sm"
                  disabled={loading}
                  onClick={() => submitPrompt(q)}
                >
                  <Sparkles className="h-3 w-3 text-accent" />
                  {q}
                </Button>
              ))}
            </div>

            <div className="min-h-[320px] space-y-3 rounded-[12px] border border-rule bg-panel/40 p-4">
              {history.length === 0 && !loading ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Bot className="h-8 w-8 text-accent" />
                  <p className="mt-2 text-[13.5px] font-semibold text-ink">
                    Ask Copilot about campaigns, customers, revenue, or Tamil drafts
                  </p>
                  <p className="mt-1 max-w-md text-[12px] text-muted">
                    Select a prompt above or enter a natural-language instruction below. All bulk launches remain gated by Campaign Manager approvals.
                  </p>
                </div>
              ) : (
                history.map((item) => (
                  <div key={item.id} className="space-y-2">
                    <div className="ml-auto max-w-[85%] rounded-[12px] border border-accent/20 bg-accent-soft px-3.5 py-2 text-[13px] text-ink">
                      {item.prompt}
                    </div>
                    <div className="max-w-[92%] space-y-2 rounded-[12px] border border-rule bg-surface p-3.5 text-[13px] text-ink">
                      <p className="whitespace-pre-wrap leading-relaxed">{item.reply}</p>
                      {item.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 text-[11px] text-muted">
                          {item.tools_used.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-1 rounded-[6px] border border-rule bg-panel px-2 py-0.5"
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald" />
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.suggested_campaign && canSaveDraft && (
                        <div className="rounded-[10px] border border-rule bg-panel/60 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-ink">
                              Draft: {item.suggested_campaign.name} (
                              {item.suggested_campaign.channel})
                            </span>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => saveSuggestedCampaign(item.suggested_campaign!)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Save Draft (Requires Approval)
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {loading && (
                <div className="max-w-[92%] rounded-[12px] border border-rule bg-surface p-3.5">
                  <KcGeminiScanner
                    compact
                    activityLabel="Scanning campaigns, CRM & Shopify attribution…"
                  />
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt(prompt);
              }}
              className="flex gap-2"
            >
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask KC Copilot (e.g. Find family combo buyers or generate Executive Brief)..."
                className="h-10 flex-1 rounded-[10px] border border-rule bg-surface px-3.5 text-[13px] text-ink outline-none focus:border-accent"
              />
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={loading || !prompt.trim()}
              >
                <Send className="h-4 w-4" />
                {loading ? "Analyzing..." : "Ask"}
              </Button>
            </form>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="none" className="lg:col-span-4">
          <SectionHeader
            title="Copilot Guardrails & Radar"
            subtitle="Transparent data grounding"
          />
          <div className="space-y-3 p-5 text-[12.5px]">
            <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
              <div className="flex items-center gap-2 font-semibold text-ink">
                <TrendingUp className="h-4 w-4 text-accent" />
                Revenue Radar Signals
              </div>
              <p className="mt-1 text-muted">
                Surfaces real unanswered threads, active VIP buyers, and recent API failures — never fabricates external trend percentages.
              </p>
            </div>
            <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
              <p className="font-semibold text-ink">Mandatory Approval Gate</p>
              <p className="mt-1 text-muted">
                Copilot can prepare Tamil/English campaign drafts and briefs, but cannot send WhatsApp/SMS/Voice broadcasts or spend funds autonomously.
              </p>
            </div>
          </div>
        </SurfaceCard>
      </div>
    </PageTransition>
  );
}
