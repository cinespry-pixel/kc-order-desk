import type {
  MarketingContact,
  MarketingFlow,
  MarketingFlowRun,
  MarketingGlobalControls,
} from "@/lib/marketing/types";

export function executeFlowRun(params: {
  flow: MarketingFlow;
  contact: MarketingContact | null;
  controls: MarketingGlobalControls;
  isDryRun: boolean;
  triggerPayload?: Record<string, unknown>;
}): Omit<MarketingFlowRun, "id"> {
  const { flow, contact, controls, isDryRun, triggerPayload = {} } = params;
  const startedAt = new Date().toISOString();
  const stepTrace: MarketingFlowRun["step_trace"] = [];

  if (controls.emergency_stop && !isDryRun) {
    stepTrace.push({
      node_id: "global-guard",
      label: "Emergency Stop Guard",
      status: "blocked",
      note: "Global emergency stop is active; live sends blocked.",
      at: startedAt,
    });
    return {
      flow_id: flow.id,
      flow_name: flow.name,
      flow_version: flow.version,
      contact_id: contact?.id || null,
      contact_name: contact?.full_name || "Test Contact",
      is_dry_run: isDryRun,
      status: "exited",
      trigger_payload: triggerPayload,
      step_trace: stepTrace,
      started_at: startedAt,
      finished_at: new Date().toISOString(),
    };
  }

  // Topological walk from trigger node(s) following edges cleanly
  const nodeMap = new Map(flow.nodes.map((n) => [n.id, n]));
  const visited = new Set<string>();
  const queue = flow.nodes.filter((n) => n.category === "trigger").map((n) => n.id);
  if (queue.length === 0 && flow.nodes[0]) {
    queue.push(flow.nodes[0].id);
  }

  let runStatus: MarketingFlowRun["status"] = "completed";

  while (queue.length > 0 && visited.size < 40) {
    const nodeId = queue.shift()!;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    const nowIso = new Date().toISOString();
    let stepOk = true;
    let note = `${node.type} evaluated`;

    if (node.category === "trigger") {
      note = `Triggered on ${node.type} (v${flow.version})`;
    } else if (node.type === "consent_check") {
      const ch = String(node.config.channel || contact?.preferred_channel || "whatsapp");
      const opted =
        ch === "email"
          ? contact?.email_opt_in
          : ch === "sms"
            ? contact?.sms_opt_in
            : ch === "voice"
              ? contact?.voice_opt_in
              : contact?.whatsapp_opt_in;
      if (contact && (contact.suppressed || !opted)) {
        stepOk = false;
        note = `Consent missing or contact suppressed for ${ch}; exiting safely.`;
        runStatus = "exited";
      } else {
        note = `Opt-in verified for ${ch}.`;
      }
    } else if (node.type === "if_else" || node.type === "order_value_condition") {
      const minVal = Number(node.config.min_spent || 0);
      const actual = contact?.total_spent || 0;
      const passed = actual >= minVal;
      note = passed
        ? `Condition passed (₹${actual} >= ₹${minVal})`
        : `Branched False (₹${actual} < ₹${minVal})`;
    } else if (node.type === "delay") {
      const mins = Number(node.config.minutes || 30);
      note = isDryRun
        ? `Dry-run simulated ${mins}m wait window`
        : `Scheduled ${mins}m wait checkpoint`;
    } else if (node.type === "exit_on_purchase" || node.type === "end") {
      note = `Journey completed at ${node.label}`;
    } else {
      note = isDryRun
        ? `[Dry Run] Prepared ${node.type} (${String(node.config.channel || "multi")})`
        : `Queued ${node.type} execution for delivery adapter`;
    }

    stepTrace.push({
      node_id: node.id,
      label: node.label,
      status: stepOk ? "ok" : "blocked",
      note,
      at: nowIso,
    });

    if (!stepOk) break;

    const outgoing = flow.edges.filter((e) => e.source === node.id);
    for (const edge of outgoing) {
      queue.push(edge.target);
    }
  }

  return {
    flow_id: flow.id,
    flow_name: flow.name,
    flow_version: flow.version,
    contact_id: contact?.id || null,
    contact_name: contact?.full_name || "Dry-Run Contact",
    is_dry_run: isDryRun,
    status: runStatus,
    trigger_payload: triggerPayload,
    step_trace: stepTrace,
    started_at: startedAt,
    finished_at: new Date().toISOString(),
  };
}
