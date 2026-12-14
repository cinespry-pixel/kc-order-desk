"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Megaphone,
  Pause,
  Play,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  CampaignSimulationResult,
  MarketingCampaign,
  MarketingChannel,
  MarketingSegment,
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
import { ChannelBadge, EmptyMarketingState, StatusPill, formatInr } from "./marketing-ui";

const FESTIVAL_PRESETS = [
  {
    id: "pongal",
    label: "Pongal Silk Heritage",
    channel: "whatsapp" as MarketingChannel,
    subject: "Pongal Puthiya Vasthiram — K. Chinnadurai & Co",
    body: "Thai Pongal Nalvazhthukkal {{name}}! Explore new Kanchipuram & Cotton Saree collections with complimentary gift packing.",
  },
  {
    id: "diwali",
    label: "Diwali Family Combo",
    channel: "whatsapp" as MarketingChannel,
    subject: "Diwali Family Combo Festival Offer",
    body: "Celebrate Deepavali with our signature Family Combo Textiles at K. Chinnadurai & Co. Early VIP access is open.",
  },
  {
    id: "aadi",
    label: "Aadi Mega Textile Sale",
    channel: "sms" as MarketingChannel,
    subject: "Aadi Sale",
    body: "K. Chinnadurai & Co Aadi Mega Sale! Exclusive festive pricing on silk & ethnic wear across all branches.",
  },
  {
    id: "wedding",
    label: "Muhurtham Wedding VIP",
    channel: "email" as MarketingChannel,
    subject: "Private Muhurtham Bridal Styling Invitation",
    body: "Vanakkam {{name}}, book a dedicated bridal & wedding family shopping appointment at K. Chinnadurai & Co.",
  },
];

export function CampaignManagerView({
  initialCampaigns,
  segments,
  branches,
  userRole,
}: {
  initialCampaigns: MarketingCampaign[];
  segments: MarketingSegment[];
  branches: string[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(initialCampaigns);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<MarketingChannel | "multi">("whatsapp");
  const [branch, setBranch] = useState("All Branches");
  const [segmentId, setSegmentId] = useState(segments[0]?.id || "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [budgetLimit, setBudgetLimit] = useState(5000);
  const [isSandbox, setIsSandbox] = useState(true);
  const [simulation, setSimulation] = useState<CampaignSimulationResult | null>(null);
  const [busy, setBusy] = useState(false);

  // AI Campaign Architect state
  const [architectGoal, setArchitectGoal] = useState(
    "Create a Pongal campaign targeting repeat family combo customers"
  );
  const [architectLoading, setArchitectLoading] = useState(false);
  const [architectResult, setArchitectResult] = useState<{
    title: string;
    recommended_segment: string;
    recommended_segment_id: string | null;
    whatsapp_template_draft: string;
    email_subject_draft: string;
    email_html_draft: string;
    sms_draft: string;
    social_reel_idea: string;
    schedule_suggestion: string;
    internal_tasks: string[];
    engine: string;
  } | null>(null);

  const canCreate = userRole !== "managing_director";
  const canApproveOrLaunch =
    userRole === "team_lead" || userRole === "ecommerce_manager";

  function applyFestivalPreset(presetId: string) {
    const p = FESTIVAL_PRESETS.find((f) => f.id === presetId);
    if (!p) return;
    setName(p.label);
    setChannel(p.channel);
    setSubject(p.subject);
    setBody(p.body);
    setSimulation(null);
  }

  async function runAiArchitect() {
    if (!architectGoal.trim()) return;
    setArchitectLoading(true);
    try {
      const res = await fetch("/api/marketing/ai-architect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "campaign", prompt: architectGoal.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Architect failed");
      setArchitectResult(json.campaign_blueprint);
      pushToast(`Campaign blueprint generated (${json.campaign_blueprint.engine})`, {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setArchitectLoading(false);
    }
  }

  async function runSimulator() {
    if (!name.trim() || !body.trim()) {
      pushToast("Enter campaign name and message before simulating", { variant: "error" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          simulate_only: true,
          name: name.trim(),
          channel,
          branch,
          segment_id: segmentId || null,
          subject: subject.trim() || null,
          body: body.trim(),
          budget_limit_inr: Number(budgetLimit) || 5000,
          is_sandbox: isSandbox,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      setSimulation(json.simulation);
      pushToast("Campaign pre-flight simulation completed", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Simulation failed", {
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function createDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate || !name.trim() || !body.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          channel,
          branch,
          segment_id: segmentId || null,
          subject: subject.trim() || null,
          body: body.trim(),
          budget_limit_inr: Number(budgetLimit) || 5000,
          is_sandbox: isSandbox,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Create failed");
      setCampaigns((prev) => [json.campaign, ...prev]);
      setName("");
      setBody("");
      setSubject("");
      setSimulation(null);
      pushToast("Campaign draft created (requires approval before launch)", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save campaign", {
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function mutateCampaign(
    id: string,
    action: "approve" | "launch" | "pause" | "resume" | "cancel"
  ) {
    if (!canApproveOrLaunch) return;
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Campaign update failed");
      if (json.campaign) {
        setCampaigns((prev) =>
          prev.map((c) => (c.id === id ? json.campaign : c))
        );
      }
      pushToast(`Campaign ${action} completed`, { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", {
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Festival Studio, Simulator & Governance"
        title="Campaign Manager"
        description="Build omnichannel campaigns with pre-send Campaign Simulator, Customer Fatigue Shield, approval gates, and Tamil festival presets."
      />

      {/* AI Campaign Architect */}
      <SurfaceCard padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">AI Campaign Architect</h2>
            <p className="text-[13px] text-muted">
              Describe a business goal in plain language to draft segments, WhatsApp/Email/SMS copy, social hooks &amp; team tasks.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={architectGoal}
            onChange={(e) => setArchitectGoal(e.target.value)}
            placeholder="e.g. Create a Pongal campaign targeting repeat family combo customers"
            className="h-10 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
          />
          <Button
            variant="primary"
            size="md"
            disabled={architectLoading}
            onClick={runAiArchitect}
          >
            <Sparkles className="h-4 w-4" />
            {architectLoading ? "Architecting..." : "Generate Blueprint"}
          </Button>
        </div>
        {architectResult && (
          <div className="space-y-2.5 rounded-[12px] border border-rule bg-panel/60 p-4 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                Recommended Segment: {architectResult.recommended_segment} ·{" "}
                {architectResult.schedule_suggestion}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setName(architectResult.title);
                  setChannel("whatsapp");
                  if (architectResult.recommended_segment_id) {
                    setSegmentId(architectResult.recommended_segment_id);
                  }
                  setSubject(architectResult.email_subject_draft);
                  setBody(architectResult.whatsapp_template_draft);
                  pushToast("Loaded AI blueprint into New Campaign Draft", {
                    variant: "success",
                  });
                }}
              >
                Load Into Draft Form
              </Button>
            </div>
            <p className="text-muted">
              <strong className="text-ink">WhatsApp:</strong> {architectResult.whatsapp_template_draft}
            </p>
            <p className="text-muted">
              <strong className="text-ink">Email Subject:</strong> {architectResult.email_subject_draft}
            </p>
            <p className="text-muted">
              <strong className="text-ink">Social Hook:</strong> {architectResult.social_reel_idea}
            </p>
            <p className="text-muted">
              <strong className="text-ink">Suggested Team Tasks:</strong>{" "}
              {architectResult.internal_tasks.join(" · ")}
            </p>
          </div>
        )}
      </SurfaceCard>

      {/* Festival Campaign Studio */}
      <SurfaceCard padding="md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <h2 className="text-[13.5px] font-semibold text-ink">
              Festival Campaign Studio Presets
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {FESTIVAL_PRESETS.map((p) => (
              <Button
                key={p.id}
                variant="subtle"
                size="sm"
                onClick={() => applyFestivalPreset(p.id)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </SurfaceCard>

      {/* Builder + Pre-flight Simulator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="New Campaign Draft"
            subtitle="High-volume sends require Team Lead or Manager approval"
          />
          <form onSubmit={createDraft} className="space-y-3.5 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[12px] font-medium text-muted">Campaign Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Pongal Repeat Silk Launch"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as MarketingChannel | "multi")}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="whatsapp">WhatsApp Cloud API</option>
                  <option value="email">Email Marketing</option>
                  <option value="sms">SMS DLT</option>
                  <option value="instagram">Instagram DM</option>
                  <option value="multi">Multi-Channel</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Target Segment</label>
                <select
                  value={segmentId}
                  onChange={(e) => setSegmentId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="">All CRM Contacts</option>
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.member_count ?? 0})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Branch</label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="All Branches">All Branches</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Spend Cap (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">Subject / Header</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Optional email subject or WhatsApp headline"
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
              />
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">Campaign Content</label>
              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write English, Tamil, or Tanglish campaign copy..."
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={isSandbox}
                  onChange={(e) => setIsSandbox(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Sandbox Dry-Run Mode (safe testing without external dispatch)
              </label>
              {canCreate && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={busy}
                    onClick={runSimulator}
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Simulate
                  </Button>
                  <Button type="submit" variant="primary" size="md" disabled={busy}>
                    <Plus className="h-4 w-4" />
                    Save Draft
                  </Button>
                </div>
              )}
            </div>
          </form>
        </SurfaceCard>

        {/* Campaign Simulator Panel */}
        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader
            title="Pre-Flight Campaign Simulator"
            subtitle="Audience eligibility, consent checks, Fatigue Shield & budget impact"
          />
          <div className="p-5">
            {!simulation ? (
              <EmptyMarketingState
                icon={FlaskConical}
                title="Run Simulation Before Launch"
                description="Click Simulate to calculate eligible audience count, opt-in exclusions, Fatigue Shield blocks, and estimated INR spend from real CRM contacts."
              />
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
                    <p className="text-[11px] text-muted">Eligible Audience</p>
                    <p className="mt-0.5 text-[20px] font-semibold text-emerald tabular-nums">
                      {simulation.eligible_count}
                    </p>
                    <p className="text-[11px] text-muted">
                      of {simulation.total_segment_count} in segment
                    </p>
                  </div>
                  <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
                    <p className="text-[11px] text-muted">Estimated Cost</p>
                    <p className="mt-0.5 text-[20px] font-semibold text-ink tabular-nums">
                      {formatInr(simulation.estimated_cost_inr)}
                    </p>
                    <p className="text-[11px] text-muted">
                      {simulation.can_launch ? "Ready for approval" : "Blocked by guards"}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-[10px] border border-rule bg-panel/30 p-3 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-muted">Excluded (No Opt-In Consent)</span>
                    <span className="font-medium text-ink tabular-nums">
                      {simulation.excluded_no_consent}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Excluded (Suppressed / Opted Out)</span>
                    <span className="font-medium text-ink tabular-nums">
                      {simulation.excluded_suppressed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Excluded (Fatigue Shield)</span>
                    <span className="font-medium text-ink tabular-nums">
                      {simulation.excluded_fatigue_shield}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Excluded (Missing Contact Identifier)</span>
                    <span className="font-medium text-ink tabular-nums">
                      {simulation.excluded_missing_contact}
                    </span>
                  </div>
                </div>

                {simulation.warnings.length > 0 && (
                  <div className="space-y-1.5 rounded-[10px] border border-amber/30 bg-amber-soft/60 p-3 text-[12px] text-ink">
                    {simulation.warnings.map((w, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Campaign List */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="All Campaigns"
          subtitle={`${campaigns.length} campaign records`}
        />
        {campaigns.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={Megaphone}
              title="No campaigns created yet"
              description="Select a Festival Campaign Preset or write a custom draft above to simulate and launch."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Campaign</th>
                  <th className="px-4 py-2.5">Channel</th>
                  <th className="px-4 py-2.5">Mode</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Delivery</th>
                  <th className="px-4 py-2.5">Spend / Rev</th>
                  <th className="px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-panel/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{c.name}</p>
                      <p className="text-[11px] text-muted">
                        {c.branch} · Cap {formatInr(c.budget_limit_inr)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <ChannelBadge channel={c.channel} />
                    </td>
                    <td className="px-4 py-3 text-[11.5px] text-muted">
                      {c.is_sandbox ? "Sandbox" : "Live"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={c.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted">
                      {c.sent_count}/{c.recipients_targeted} sent · {c.failed_count} failed
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="text-muted">{formatInr(c.actual_cost_inr)}</span>
                      <span className="mx-1 text-subtle">/</span>
                      <span className="font-medium text-emerald">
                        {formatInr(c.attributed_revenue_inr)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {canApproveOrLaunch && (
                        <div className="flex flex-wrap gap-1.5">
                          {(c.status === "draft" || c.status === "pending_approval") && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => mutateCampaign(c.id, "approve")}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                          )}
                          {(c.status === "approved" ||
                            c.status === "draft" ||
                            c.status === "paused") && (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busy}
                              onClick={() => mutateCampaign(c.id, "launch")}
                            >
                              <Play className="h-3.5 w-3.5" />
                              Launch
                            </Button>
                          )}
                          {c.status === "sending" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => mutateCampaign(c.id, "pause")}
                            >
                              <Pause className="h-3.5 w-3.5" />
                              Pause
                            </Button>
                          )}
                          {c.status !== "completed" && c.status !== "cancelled" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => mutateCampaign(c.id, "cancel")}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
