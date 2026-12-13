"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bug,
  Instagram,
  Play,
  Plus,
  ShieldAlert,
} from "lucide-react";
import type {
  InstagramAutoRule,
  InstagramDebugLog,
  InstagramTriggerType,
  MarketingProviderConfig,
} from "@/lib/marketing/types";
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
import { EmptyMarketingState, StatusPill, formatIstShort } from "./marketing-ui";

export function InstagramAutomationView({
  initialRules,
  initialLogs,
  igProvider,
  userRole,
}: {
  initialRules: InstagramAutoRule[];
  initialLogs: InstagramDebugLog[];
  igProvider: MarketingProviderConfig | null;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [rules, setRules] = useState<InstagramAutoRule[]>(initialRules);
  const [logs, setLogs] = useState<InstagramDebugLog[]>(initialLogs);

  const [ruleName, setRuleName] = useState("");
  const [triggerType, setTriggerType] =
    useState<InstagramTriggerType>("comment_keyword");
  const [keywordsText, setKeywordsText] = useState("price, link, saree");
  const [publicReply, setPublicReply] = useState(
    "Check your DM! Sent full collection link & price details."
  );
  const [dmReply, setDmReply] = useState(
    "Vanakkam! Here is our latest Kanchipuram Silk collection from K. Chinnadurai & Co: https://kchinnadurai.in"
  );
  const [workingHours, setWorkingHours] = useState(false);
  const [priority, setPriority] = useState(10);
  const [savingRule, setSavingRule] = useState(false);

  // Event Debugger State
  const [simHandle, setSimHandle] = useState("priya_chennai");
  const [simTrigger, setSimTrigger] =
    useState<InstagramTriggerType>("comment_keyword");
  const [simText, setSimText] = useState("Price please! Love this silk saree");
  const [simulating, setSimulating] = useState(false);

  const canManage =
    userRole === "team_lead" ||
    userRole === "ecommerce_manager" ||
    userRole === "creative_staff";

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim() || !dmReply.trim() || !canManage) return;
    setSavingRule(true);
    try {
      const keywords = keywordsText
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await fetch("/api/marketing/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ruleName.trim(),
          account_handle: String(igProvider?.config?.account_handle || ""),
          trigger_type: triggerType,
          keywords,
          match_mode: triggerType === "any_comment" ? "any" : "contains",
          public_reply_text: publicReply.trim() || null,
          dm_reply_text: dmReply.trim(),
          ai_enabled: true,
          languages: ["en", "ta", "tanglish"],
          working_hours_enabled: workingHours,
          priority: Number(priority) || 10,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save rule");
      setRules((prev) => [json.rule, ...prev]);
      setRuleName("");
      pushToast("Instagram Auto DM rule saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save rule", {
        variant: "error",
      });
    } finally {
      setSavingRule(false);
    }
  }

  async function runDebugger() {
    if (!simText.trim() || !canManage) return;
    setSimulating(true);
    try {
      const res = await fetch("/api/marketing/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "debug_simulate",
          sender_handle: simHandle.trim(),
          trigger_type: simTrigger,
          incoming_text: simText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      setLogs((prev) => [json.log, ...prev]);
      pushToast("Debugger trace executed", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Debugger failed", {
        variant: "error",
      });
    } finally {
      setSimulating(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Official Meta Instagram Graph API"
        title="Instagram Auto DM"
        description="Comment-to-DM, Reel keyword triggers, Story reply automation, multilingual Tamil/English/Tanglish replies, and execution debugger."
        badge={
          <StatusPill
            status={igProvider?.status || "unconfigured"}
            label={
              igProvider?.status === "connected"
                ? "Instagram API Connected"
                : "Meta OAuth Required"
            }
          />
        }
        actions={
          <Link href="/marketing/settings">
            <Button variant="secondary" size="md">
              Connect IG Professional
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        }
      />

      <div className="flex items-start gap-3 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[12.5px] text-muted">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
        <p>
          <strong className="text-ink">Meta Policy Compliance:</strong> Only official Instagram Messaging & Comment triggers (`instagram_manage_comments`, `instagram_manage_messages`) are supported. Unsolicited cold DMs and unauthorized follow-trigger loops are disabled.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Rule Creator */}
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="Create Auto DM Rule"
            subtitle="Trigger replies from Reel comments, Post keywords, Story mentions, or first DMs"
          />
          <form onSubmit={handleSaveRule} className="space-y-3.5 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[12px] font-medium text-muted">Rule Name</label>
                <input
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Reel Price & Link Auto DM"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Trigger Type</label>
                <select
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as InstagramTriggerType)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="comment_keyword">Comment / Reel Keyword</option>
                  <option value="any_comment">Any Comment on Post/Reel</option>
                  <option value="story_reply">Story Reply</option>
                  <option value="story_mention">Story Mention</option>
                  <option value="dm_first_message">First DM Welcome</option>
                  <option value="dm_keyword">DM Keyword Match</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-[12px] font-medium text-muted">
                  Keywords (comma separated)
                </label>
                <input
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Priority (1 = Highest)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">
                Public Comment Reply (Optional)
              </label>
              <input
                value={publicReply}
                onChange={(e) => setPublicReply(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
              />
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">
                Direct Message Reply (Tamil / English / Tanglish)
              </label>
              <textarea
                required
                rows={3}
                value={dmReply}
                onChange={(e) => setDmReply(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={workingHours}
                  onChange={(e) => setWorkingHours(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Enforce IST Working Hours (09:00–21:00)
              </label>
              {canManage && (
                <Button type="submit" variant="primary" size="md" disabled={savingRule}>
                  <Plus className="h-4 w-4" />
                  {savingRule ? "Saving..." : "Save Rule"}
                </Button>
              )}
            </div>
          </form>
        </SurfaceCard>

        {/* Automation Debugger */}
        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader
            title="Automation Event Debugger"
            subtitle="Dry-run test incoming comments & DMs against active rules"
          />
          <div className="space-y-3 p-5">
            <div>
              <label className="text-[12px] font-medium text-muted">Sender IG Handle</label>
              <input
                value={simHandle}
                onChange={(e) => setSimHandle(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
              />
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Event Trigger</label>
              <select
                value={simTrigger}
                onChange={(e) => setSimTrigger(e.target.value as InstagramTriggerType)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
              >
                <option value="comment_keyword">Comment Keyword</option>
                <option value="any_comment">Any Comment</option>
                <option value="story_reply">Story Reply</option>
                <option value="dm_first_message">DM First Message</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Incoming Text</label>
              <textarea
                rows={2}
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-2.5 text-[13px] text-ink"
              />
            </div>
            {canManage && (
              <Button
                variant="primary"
                size="md"
                className="w-full"
                disabled={simulating}
                onClick={runDebugger}
              >
                <Play className="h-3.5 w-3.5" />
                {simulating ? "Simulating..." : "Run Event Trace"}
              </Button>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Rules + Debugger Execution Trace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SurfaceCard padding="none">
          <SectionHeader
            title="Active Auto DM Rules"
            subtitle={`${rules.length} configured automation rules`}
          />
          {rules.length === 0 ? (
            <div className="p-5">
              <EmptyMarketingState
                icon={Instagram}
                title="No Instagram triggers yet"
                description="Create your first Comment-to-DM or Story Reply rule above to test matching in the Event Debugger."
              />
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {rules.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">{r.name}</p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {r.trigger_type.replace(/_/g, " ")} · Keywords:{" "}
                      {r.keywords.join(", ") || "any"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11.5px] text-muted tabular-nums">
                      P{r.priority}
                    </span>
                    <StatusPill status={r.is_active ? "active" : "paused"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard padding="none">
          <SectionHeader
            title="Event Debugger Trace Log"
            subtitle="Shows matched trigger, keyword, executed action, latency & status"
          />
          {logs.length === 0 ? (
            <div className="p-5">
              <EmptyMarketingState
                icon={Bug}
                title="No trace events yet"
                description="Use the Automation Event Debugger above or connect Meta webhooks to inspect live event traces."
              />
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {logs.slice(0, 8).map((l) => (
                <div key={l.id} className="space-y-1 px-5 py-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      @{l.sender_handle} · {l.matched_keyword || l.trigger_type}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-muted">{l.execution_ms} ms</span>
                      <StatusPill status={l.status} />
                    </div>
                  </div>
                  <p className="text-muted">Input: &ldquo;{l.incoming_text}&rdquo;</p>
                  <p className="text-ink">Action: {l.executed_action}</p>
                  <p className="text-[11px] text-subtle">{formatIstShort(l.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>
    </PageTransition>
  );
}
