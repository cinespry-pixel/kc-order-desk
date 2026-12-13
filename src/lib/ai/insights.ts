import crypto from "crypto";
import { getDashboardDataForSession, listTeamTasks } from "@/lib/data-repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AiProactiveInsight } from "@/lib/ai/types";
import {
  getMarketingOverviewMetrics,
  listMarketingCampaigns,
  listMarketingProviders,
} from "@/lib/marketing/store";
import type { SessionContext, UserRole } from "@/lib/types";

const MGMT_ROLES: UserRole[] = ["managing_director", "team_lead", "ecommerce_manager"];

async function getDevAiOs() {
  const dev = await import("@/lib/dev-fixtures");
  const state = dev.readDevState();
  if (!state.aiOs) {
    state.aiOs = {
      knowledgeDocs: [],
      knowledgeChunks: [],
      conversations: [],
      messages: [],
      memories: [],
      userPrefs: {},
      insights: [],
      usageLogs: [],
      actionAudits: [],
    };
    dev.writeDevState(state);
  }
  return { dev, state, ai: state.aiOs };
}

export async function generateWorkspaceInsights(
  session: SessionContext
): Promise<AiProactiveInsight[]> {
  const [dash, tasksData, mkt, campaigns, providers] = await Promise.all([
    getDashboardDataForSession(session),
    listTeamTasks(session),
    getMarketingOverviewMetrics(session),
    listMarketingCampaigns(session),
    listMarketingProviders(session),
  ]);

  const now = new Date().toISOString();
  const candidates: AiProactiveInsight[] = [];

  if (dash.overdue_orders > 0) {
    candidates.push({
      id: "insight-overdue-orders",
      category: "overdue_orders",
      severity: dash.overdue_orders >= 5 ? "critical" : "warning",
      title: `${dash.overdue_orders} Overdue Orders Need Fulfillment Attention`,
      detail: `Active overdue queue has ${dash.overdue_orders} orders breaching SLA thresholds (${dash.on_hold_orders} on hold).`,
      metrics: { overdue: dash.overdue_orders, on_hold: dash.on_hold_orders },
      target_route: "/orders/overdue",
      allowed_roles: ["managing_director", "team_lead", "ecommerce_manager", "staff"],
      status: "active",
      created_at: now,
    });
  }

  if (mkt.pending_customer_replies > 0) {
    candidates.push({
      id: "insight-unanswered-inbox",
      category: "unanswered_inbox",
      severity: mkt.pending_customer_replies >= 5 ? "critical" : "warning",
      title: `${mkt.pending_customer_replies} Unanswered Customer Conversations`,
      detail: "Customers in Unified Inbox are awaiting replies across WhatsApp/Instagram/Email.",
      metrics: { pending_replies: mkt.pending_customer_replies },
      target_route: "/marketing/inbox",
      allowed_roles: ["managing_director", "team_lead", "ecommerce_manager", "staff", "creative_staff"],
      status: "active",
      created_at: now,
    });
  }

  const overdueTasks = tasksData.tasks.filter(
    (t) => t.status !== "completed" && t.due_at && new Date(t.due_at).getTime() < Date.now()
  );
  if (overdueTasks.length > 0) {
    candidates.push({
      id: "insight-delayed-tasks",
      category: "delayed_tasks",
      severity: "warning",
      title: `${overdueTasks.length} Creative / Ops Tasks Past Due Date`,
      detail: `Review delayed items such as "${overdueTasks[0].title}".`,
      metrics: { delayed_tasks: overdueTasks.length },
      target_route: "/tasks",
      allowed_roles: ["managing_director", "team_lead", "ecommerce_manager", "creative_staff"],
      status: "active",
      created_at: now,
    });
  }

  const failedCampaigns = campaigns.filter((c) => c.status === "failed" || c.failed_count > 0);
  if (failedCampaigns.length > 0) {
    candidates.push({
      id: "insight-failed-campaigns",
      category: "campaign_failure",
      severity: "critical",
      title: `${failedCampaigns.length} Marketing Campaigns Reported Send Failures`,
      detail: `Inspect "${failedCampaigns[0].name}" in Activity & API Logs before retrying.`,
      metrics: { failed_campaigns: failedCampaigns.length },
      target_route: "/marketing/logs",
      allowed_roles: MGMT_ROLES,
      status: "active",
      created_at: now,
    });
  }

  const erroredProviders = providers.filter((p) => p.status === "error");
  if (erroredProviders.length > 0) {
    candidates.push({
      id: "insight-integration-errors",
      category: "integration_health",
      severity: "critical",
      title: `${erroredProviders.length} Integration Provider(s) Require Credential Fix`,
      detail: erroredProviders.map((p) => p.display_name).join(", "),
      metrics: { errored_providers: erroredProviders.length },
      target_route: "/marketing/settings",
      allowed_roles: MGMT_ROLES,
      status: "active",
      created_at: now,
    });
  }

  if (candidates.length === 0) {
    candidates.push({
      id: "insight-healthy-pulse",
      category: "workload_balance",
      severity: "info",
      title: "Business Pulse Healthy — Zero Critical Bottlenecks",
      detail: `${dash.total_orders} orders tracked, ${dash.overdue_orders} overdue, ${mkt.pending_customer_replies} unanswered customer threads.`,
      metrics: { total_orders: dash.total_orders },
      target_route: "/",
      allowed_roles: ["managing_director", "team_lead", "ecommerce_manager", "staff", "creative_staff"],
      status: "active",
      created_at: now,
    });
  }

  // Merge user dismiss/snooze overrides cleanly
  let existingOverrides: AiProactiveInsight[] = [];
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    existingOverrides = (ai.insights as unknown as AiProactiveInsight[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("application_settings")
        .select("value")
        .eq("key", "kc_ai_insight_states")
        .maybeSingle();
      existingOverrides = ((data?.value as { insights?: AiProactiveInsight[] })?.insights) || [];
    }
  }

  const overrideMap = new Map(existingOverrides.map((i) => [i.id, i]));
  return candidates
    .filter((c) => c.allowed_roles.includes(session.user.role_id))
    .map((c) => {
      const ov = overrideMap.get(c.id);
      if (!ov) return c;
      if (ov.status === "dismissed") return { ...c, status: "dismissed" as const };
      if (
        ov.status === "snoozed" &&
        ov.snoozed_until &&
        new Date(ov.snoozed_until).getTime() > Date.now()
      ) {
        return { ...c, status: "snoozed" as const, snoozed_until: ov.snoozed_until };
      }
      return c;
    })
    .filter((c) => c.status === "active");
}

export async function updateInsightStatus(
  session: SessionContext,
  id: string,
  status: "dismissed" | "snoozed" | "active"
) {
  const snoozed_until =
    status === "snoozed" ? new Date(Date.now() + 24 * 3600_000).toISOString() : null;
  const entry: Partial<AiProactiveInsight> & { id: string } = {
    id: id || crypto.randomUUID(),
    status,
    snoozed_until,
  };

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    const list = (ai.insights as unknown as AiProactiveInsight[]) || [];
    const next = list.filter((i) => i.id !== id);
    next.push(entry as AiProactiveInsight);
    ai.insights = next as unknown as Array<Record<string, unknown>>;
    dev.writeDevState(state);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "kc_ai_insight_states")
    .maybeSingle();
  const prev = ((data?.value as { insights?: AiProactiveInsight[] })?.insights) || [];
  const next = prev.filter((i) => i.id !== id);
  next.push(entry as AiProactiveInsight);
  await admin.from("application_settings").upsert({
    key: "kc_ai_insight_states",
    value: { insights: next },
    updated_by: session.user.id,
  });
}
