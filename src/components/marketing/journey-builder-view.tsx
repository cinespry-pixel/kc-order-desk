"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  GitBranch,
  Play,
  Plus,
  Rocket,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  MarketingContact,
  MarketingFlow,
  MarketingFlowEdge,
  MarketingFlowNode,
  MarketingFlowRun,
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

const DEFAULT_ABANDONED_FLOW_NODES: MarketingFlowNode[] = [
  {
    id: "n-trigger",
    category: "trigger",
    type: "abandoned_checkout",
    label: "Abandoned Checkout",
    x: 60,
    y: 90,
    config: {},
  },
  {
    id: "n-delay",
    category: "logic",
    type: "delay",
    label: "Wait 30 Mins",
    x: 290,
    y: 90,
    config: { minutes: 30 },
  },
  {
    id: "n-consent",
    category: "logic",
    type: "consent_check",
    label: "Consent Validation",
    x: 520,
    y: 90,
    config: { channel: "whatsapp" },
  },
  {
    id: "n-wa",
    category: "action",
    type: "send_whatsapp",
    label: "Send WhatsApp Recovery",
    x: 750,
    y: 90,
    config: { template: "abandoned_recovery" },
  },
];

const DEFAULT_ABANDONED_FLOW_EDGES: MarketingFlowEdge[] = [
  { id: "e1", source: "n-trigger", target: "n-delay" },
  { id: "e2", source: "n-delay", target: "n-consent" },
  { id: "e3", source: "n-consent", target: "n-wa" },
];

export function JourneyBuilderView({
  initialFlows,
  initialRuns,
  contacts,
  userRole,
}: {
  initialFlows: MarketingFlow[];
  initialRuns: MarketingFlowRun[];
  contacts: MarketingContact[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [flows, setFlows] = useState<MarketingFlow[]>(initialFlows);
  const [runs, setRuns] = useState<MarketingFlowRun[]>(initialRuns);
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(
    initialFlows[0]?.id || null
  );

  const [name, setName] = useState("Abandoned Checkout Recovery");
  const [triggerType, setTriggerType] = useState("abandoned_checkout");
  const [nodes, setNodes] = useState<MarketingFlowNode[]>(
    initialFlows[0]?.nodes || DEFAULT_ABANDONED_FLOW_NODES
  );
  const [edges, setEdges] = useState<MarketingFlowEdge[]>(
    initialFlows[0]?.edges || DEFAULT_ABANDONED_FLOW_EDGES
  );
  const [zoom, setZoom] = useState(1);
  const [simContactId, setSimContactId] = useState(contacts[0]?.id || "");
  const [busy, setBusy] = useState(false);

  // AI Automation Creator state
  const [aiGoal, setAiGoal] = useState(
    "When someone comments PRICE on our Instagram reel, send the product link, ask their preferred size, and assign to our sales team."
  );
  const [aiNote, setAiNote] = useState<string | null>(null);

  const canEdit = userRole === "team_lead" || userRole === "ecommerce_manager";

  async function generateFlowWithAi() {
    if (!aiGoal.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/ai-architect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "automation", prompt: aiGoal.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate automation");
      const draft = json.draft;
      setSelectedFlowId(null);
      setName(draft.name);
      setTriggerType(draft.trigger_type);
      setNodes(
        (draft.nodes || []).map((n: { id: string; type: "trigger" | "condition" | "action"; label: string; config: Record<string, unknown>; x: number; y: number }) => ({
          id: n.id,
          category: n.type === "trigger" ? "trigger" : n.type === "condition" ? "logic" : "action",
          type: n.type,
          label: n.label,
          x: n.x,
          y: n.y,
          config: n.config || {},
        }))
      );
      setEdges(draft.edges || []);
      setAiNote(`${json.rationale} (Engine: ${json.engine} — Review before publishing)`);
      pushToast("Draft workflow loaded onto canvas for review", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "AI creator failed", {
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  function loadFlowIntoCanvas(f: MarketingFlow) {
    setSelectedFlowId(f.id);
    setName(f.name);
    setTriggerType(f.trigger_type);
    setNodes(f.nodes);
    setEdges(f.edges);
  }

  function addNode(category: "logic" | "action", type: string, label: string) {
    const newNode: MarketingFlowNode = {
      id: `n-${Date.now()}`,
      category,
      type,
      label,
      x: 100 + ((nodes.length * 160) % 720),
      y: 200,
      config: {},
    };
    const prev = nodes[nodes.length - 1];
    setNodes((n) => [...n, newNode]);
    if (prev) {
      setEdges((e) => [
        ...e,
        { id: `e-${Date.now()}`, source: prev.id, target: newNode.id },
      ]);
    }
  }

  async function saveOrPublishFlow(publish: boolean) {
    if (!canEdit || !name.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/flows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedFlowId || undefined,
          name: name.trim(),
          kind: "journey",
          trigger_type: triggerType,
          nodes,
          edges,
          quiet_hours_enabled: true,
          frequency_cap_hours: 24,
          publish,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save workflow");
      const saved: MarketingFlow = json.flow;
      setSelectedFlowId(saved.id);
      setFlows((prev) => {
        const exists = prev.some((f) => f.id === saved.id);
        return exists ? prev.map((f) => (f.id === saved.id ? saved : f)) : [saved, ...prev];
      });
      pushToast(publish ? `Flow v${saved.version} published` : "Flow draft saved", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function dryRunSelectedFlow() {
    if (!selectedFlowId || !canEdit) {
      pushToast("Save the workflow first before running a dry-run trace", {
        variant: "info",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/marketing/flows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flow_id: selectedFlowId,
          contact_id: simContactId || null,
          is_dry_run: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Dry run failed");
      setRuns((prev) => [json.run, ...prev]);
      pushToast("Journey dry-run trace completed", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Dry run failed", { variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Persistent Visual Automation Engine"
        title="Journey & Automation Builder"
        description="Build cross-channel Shopify journeys with consent checks, Fatigue Shield frequency caps, versioning, and step-by-step dry runs."
        actions={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                onClick={() => saveOrPublishFlow(false)}
              >
                Save Draft
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                onClick={dryRunSelectedFlow}
              >
                <Play className="h-3.5 w-3.5" />
                Dry Run Flow
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={busy}
                onClick={() => saveOrPublishFlow(true)}
              >
                <Rocket className="h-3.5 w-3.5" />
                Publish
              </Button>
            </div>
          ) : null
        }
      />

      {/* AI Automation Creator */}
      <SurfaceCard padding="md" className="space-y-3">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">AI Automation Creator</h2>
          <p className="text-[13px] text-muted">
            Describe any customer journey in natural language — generates an editable workflow draft requiring human approval before publishing.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={aiGoal}
            onChange={(e) => setAiGoal(e.target.value)}
            placeholder="Describe automation trigger, conditions & actions..."
            className="h-10 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
          />
          <Button
            variant="primary"
            size="md"
            disabled={busy || !aiGoal.trim()}
            onClick={generateFlowWithAi}
          >
            <Sparkles className="h-4 w-4" />
            Draft Workflow with AI
          </Button>
        </div>
        {aiNote && (
          <p className="rounded-[10px] border border-emerald/25 bg-emerald-soft/60 px-3 py-2 text-[12.5px] text-ink">
            {aiNote}
          </p>
        )}
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Saved Journeys Sidebar */}
        <SurfaceCard padding="none" className="lg:col-span-3">
          <SectionHeader title="Saved Journeys" subtitle={`${flows.length} workflows`} />
          <div className="space-y-2 p-3.5">
            {canEdit && (
              <Button
                variant="subtle"
                size="sm"
                className="w-full"
                onClick={() => {
                  setSelectedFlowId(null);
                  setName("New Shopify Customer Journey");
                  setNodes(DEFAULT_ABANDONED_FLOW_NODES);
                  setEdges(DEFAULT_ABANDONED_FLOW_EDGES);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                New Journey Recipe
              </Button>
            )}
            {flows.length === 0 ? (
              <p className="px-2 py-4 text-[12px] text-muted">
                Edit the default Abandoned Checkout canvas and click Save Draft to persist your first flow.
              </p>
            ) : (
              <div className="divide-y divide-rule">
                {flows.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => loadFlowIntoCanvas(f)}
                    className={`w-full rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-panel ${
                      selectedFlowId === f.id ? "bg-accent-soft/60" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12.5px] font-semibold text-ink">
                        {f.name}
                      </span>
                      <StatusPill status={f.status} />
                    </div>
                    <p className="text-[11px] text-muted">
                      v{f.version} · {f.execution_count} runs
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </SurfaceCard>

        {/* Interactive Node Canvas */}
        <SurfaceCard padding="none" className="lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Workflow name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-panel/60 px-2.5 text-[13px] font-semibold text-ink"
              />
              <select
                aria-label="Trigger event"
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-surface px-2 text-[12px] text-ink"
              >
                <option value="abandoned_checkout">Abandoned Checkout</option>
                <option value="new_shopify_order">New Shopify Order</option>
                <option value="cod_order">COD Order Confirmation</option>
                <option value="instagram_comment">Instagram Comment</option>
                <option value="incoming_whatsapp">Incoming WhatsApp Message</option>
                <option value="customer_inactive">Customer Inactive (60d)</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              {canEdit && (
                <>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => addNode("logic", "if_else", "If / Else Branch")}
                  >
                    + Condition
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => addNode("action", "send_email", "Send Email")}
                  >
                    + Email Action
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(1))))}
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(1))))}
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="relative h-[340px] overflow-auto bg-canvas/70 p-4">
            <div
              className="relative min-h-[280px] min-w-[960px] origin-top-left"
              style={{ transform: `scale(${zoom})` }}
            >
              <svg className="pointer-events-none absolute inset-0 h-full w-full">
                {edges.map((edge) => {
                  const s = nodes.find((n) => n.id === edge.source);
                  const t = nodes.find((n) => n.id === edge.target);
                  if (!s || !t) return null;
                  return (
                    <line
                      key={edge.id}
                      x1={s.x + 170}
                      y1={s.y + 32}
                      x2={t.x}
                      y2={t.y + 32}
                      stroke="var(--rule-strong)"
                      strokeWidth="2"
                    />
                  );
                })}
              </svg>

              {nodes.map((node) => (
                <div
                  key={node.id}
                  style={{ left: node.x, top: node.y }}
                  className="absolute w-[170px] rounded-[12px] border border-rule bg-surface p-3 shadow-card"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                    {node.category}
                  </span>
                  <p className="mt-0.5 text-[12.5px] font-semibold text-ink">{node.label}</p>
                  <p className="text-[10.5px] text-muted">{node.type}</p>
                </div>
              ))}
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Execution & Dry-Run Trace */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Journey Execution & Dry-Run Trace History"
          subtitle="Persistent step-by-step evaluation log"
          action={
            <select
              aria-label="Dry run contact"
              value={simContactId}
              onChange={(e) => setSimContactId(e.target.value)}
              className="h-8 rounded-[8px] border border-rule bg-surface px-2.5 text-[12px] text-ink"
            >
              <option value="">Synthetic Sample Contact</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  Test with: {c.full_name}
                </option>
              ))}
            </select>
          }
        />
        {runs.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={GitBranch}
              title="No journey runs executed yet"
              description="Save a workflow and click Dry Run Flow to trace consent gates, frequency caps, and channel actions step-by-step."
            />
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {runs.slice(0, 6).map((run) => (
              <div key={run.id} className="space-y-2 px-5 py-3.5 text-[12.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {run.flow_name || "Journey"} v{run.flow_version} ·{" "}
                    {run.is_dry_run ? "Dry Run" : "Live"}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-muted">{formatIstShort(run.started_at)}</span>
                    <StatusPill status={run.status} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {run.step_trace.map((step, i) => (
                    <div
                      key={`${run.id}-${i}`}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-rule bg-panel/60 px-2.5 py-1 text-[11.5px]"
                    >
                      <CheckCircle2
                        className={`h-3 w-3 ${
                          step.status === "ok" ? "text-emerald" : "text-amber"
                        }`}
                      />
                      <span className="font-medium text-ink">{step.label}:</span>
                      <span className="text-muted">{step.note}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
