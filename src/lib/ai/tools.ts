import type { FunctionDeclaration } from "@google/genai";
import {
  getDashboardDataForSession,
  getIntegrationsAndSettings,
  getOrderDetailForSession,
  getPublicStorefrontData,
  listAttendanceSessions,
  listAuditLogs,
  listContentStudio,
  listOrdersForSession,
  listTeamProfiles,
  listTeamTasks,
} from "@/lib/data-repository";
import { retrieveKnowledgeContext } from "@/lib/ai/knowledge-store";
import { searchWorkspaceModules } from "@/lib/ai/registry";
import { redactForLlmPayload } from "@/lib/ai/security";
import type { AiToolExecutionTrace } from "@/lib/ai/types";
import {
  getMarketingOverviewMetrics,
  listInboxThreads,
  listInstagramAutomation,
  listMarketingApiLogs,
  listMarketingCampaigns,
  listMarketingContactsAndSegments,
  listMarketingProviders,
  listSocialPosts,
  listVoiceStudioData,
} from "@/lib/marketing/store";
import { canViewCustomerContactDetails } from "@/lib/rbac";
import { getIstBusinessDate } from "@/lib/timezone";
import type { SessionContext, UserRole } from "@/lib/types";

export interface ToolEnvelope {
  ok: boolean;
  source: string;
  timestamp_ist: string;
  missing_data_warning?: string;
  data: unknown;
}

export interface ToolDefinitionSpec {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, { type: string; description: string }>;
      required?: string[];
    };
  };
}

export const AI_TOOL_DEFINITIONS: ToolDefinitionSpec[] = [
  {
    type: "function",
    function: {
      name: "get_workspace_overview",
      description:
        "Get overall business overview: today's orders, fulfillment %, overdue count, order values, open tasks, and marketing totals.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_order_summary",
      description: "Get complete order counts, status breakdown, financial AOV/totals, and aging buckets.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_orders",
      description: "List current pending/on-hold orders and mandatory pending reasons breakdown.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_overdue_orders",
      description: "List overdue orders older than SLA hours and escalation risks.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_unfulfilled_orders",
      description: "List active unfulfilled and partially fulfilled orders awaiting packing/dispatch.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_payment_pending_summary",
      description: "Get count and value of payment-pending / COD orders.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "search_orders",
      description: "Search orders by order number (#KC-... or Shopify order), customer name, or status.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Order number, customer name, or keyword" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_order_details",
      description: "Get full detail of a specific order including items, status history, and notes.",
      parameters: {
        type: "object",
        properties: {
          order_id_or_number: { type: "string", description: "Order UUID or #KC / Shopify number" },
        },
        required: ["order_id_or_number"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_shopify_sales",
      description: "Get Shopify order sales volume, fulfilled count, and sync status.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "search_products",
      description: "Search storefront and Shopify catalog products by keyword.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Product title or category keyword" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_product_details",
      description: "Get price and stock detail for a product title or ID.",
      parameters: {
        type: "object",
        properties: { product_query: { type: "string", description: "Product name or ID" } },
        required: ["product_query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_inventory_status",
      description: "Check storefront catalog availability & out-of-stock / low-stock products.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_customer_details",
      description: "Look up CRM customer profile by name, email, or E.164 phone (management/ops only).",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Customer name, email, or phone" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_customer_purchase_history",
      description: "Get verified purchase history & LTV for a customer (management/ops only).",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Customer name, phone, or email" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_team_directory",
      description: "List KC Workspace employees, job titles, roles, and active availability.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_employee_workload",
      description: "Check order processing workload, daily targets, and open task load per employee.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_employee_attendance",
      description: "Check today's login/logout attendance sessions and online status in IST.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_employee_tasks",
      description: "List team tasks optionally filtered by employee name.",
      parameters: {
        type: "object",
        properties: { employee_name: { type: "string", description: "Optional employee name" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_team_performance",
      description: "Summarize completed vs remaining order & task metrics across the team.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_tasks",
      description: "List incomplete, in-review, or update-requested team tasks.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_content_calendar",
      description: "List Content Studio ideas and Social Media Studio scheduled posts.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_marketing_overview",
      description: "Get omnichannel Marketing OS KPIs, inbox replies, campaigns, and spend.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_campaign_performance",
      description: "List marketing campaigns with send counts, failures, and attributed revenue.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_instagram_insights",
      description: "Check Instagram Auto DM rules, recent event debugger traces, and follower counter.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_whatsapp_analytics",
      description: "Check WhatsApp recipients, delivery queue, templates, and Cloud API status.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_unanswered_conversations",
      description: "List open/pending customer conversations in the Unified Inbox needing reply.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_email_campaign_reports",
      description: "Get Email Marketing campaign stats and provider readiness.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_sms_campaign_reports",
      description: "Get SMS DLT campaign stats and provider readiness.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_voice_call_reports",
      description: "Get AI Voice agent configs and call transcripts/outcomes summary.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_customer_segments",
      description: "List dynamic RFM customer segments and member counts.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_marketing_expenses",
      description: "Get channel-wise verified marketing spend and estimated cost per conversion.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_revenue_attribution",
      description: "Get attributed Shopify & recovery revenue across channels without double counting.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_integration_health",
      description: "Inspect status of Shopify, WhatsApp, and all Marketing AI/messaging adapters.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_today_orders",
      description:
        "Get today's Asia/Kolkata (midnight-to-midnight IST) orders breakdown, internal statuses, Shopify fulfillment counts, and revenue.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_business_report",
      description:
        "Generate structured executive business report combining Order Desk, staff workload, attendance, and marketing KPIs.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_system_errors",
      description: "Check failed API logs, webhook errors, and notification delivery failures.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_automation_logs",
      description: "Inspect recent operational audit logs, sync logs, and webhook events.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_business_knowledge",
      description: "Retrieve relevant company SOPs, policies, product knowledge, and uploaded KB docs.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Topic or SOP question" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_workspace",
      description: "Find workspace pages, features, and modules available to the logged-in user.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Feature or page keyword" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate_to_page",
      description: "Resolve exact KC Workspace route URL so the user can jump directly to a page.",
      parameters: {
        type: "object",
        properties: { target: { type: "string", description: "Page or module name" } },
        required: ["target"],
      },
    },
  },
];

export const TOOL_ACTIVITY_LABELS: Record<string, string> = {
  get_workspace_overview: "Checking KC Workspace overview…",
  get_today_orders: "Checking today's orders (IST)…",
  get_order_summary: "Checking live orders summary…",
  get_pending_orders: "Inspecting pending & held orders…",
  get_overdue_orders: "Checking overdue SLA orders…",
  get_unfulfilled_orders: "Checking unfulfilled Shopify orders…",
  get_payment_pending_orders: "Reviewing COD & payment-pending orders…",
  get_payment_pending_summary: "Reviewing COD & payment-pending orders…",
  search_orders: "Searching order records…",
  get_order_details: "Reading order details…",
  get_shopify_sales: "Checking Shopify sales & sync health…",
  search_products: "Searching catalog products…",
  get_product_details: "Fetching product pricing & details…",
  get_inventory_summary: "Checking catalog availability…",
  get_inventory_status: "Checking catalog availability…",
  get_customer_insights: "Checking authorized CRM contact…",
  get_customer_details: "Checking authorized CRM contact…",
  get_customer_purchase_history: "Reviewing customer purchase history…",
  get_team_directory: "Checking KC team directory…",
  get_employee_workload: "Reviewing employee workload…",
  get_employee_attendance: "Checking live IST attendance…",
  get_employee_tasks: "Inspecting assigned team tasks…",
  get_team_performance: "Analyzing team performance…",
  get_pending_tasks: "Checking pending creative & ops tasks…",
  get_content_calendar: "Checking Content & Social calendar…",
  get_marketing_overview: "Analyzing marketing performance…",
  get_campaign_performance: "Inspecting campaign delivery & ROI…",
  get_instagram_analytics: "Checking Instagram Auto DM traces…",
  get_instagram_insights: "Checking Instagram Auto DM traces…",
  get_whatsapp_analytics: "Checking WhatsApp notifications & status…",
  get_unanswered_messages: "Scanning unanswered inbox threads…",
  get_unanswered_conversations: "Scanning unanswered inbox threads…",
  get_email_reports: "Reviewing Email Marketing stats…",
  get_email_campaign_reports: "Reviewing Email Marketing stats…",
  get_sms_reports: "Reviewing SMS DLT reports…",
  get_sms_campaign_reports: "Reviewing SMS DLT reports…",
  get_voice_call_reports: "Checking AI Voice call logs…",
  get_customer_segments: "Inspecting CRM audience segments…",
  get_marketing_expenses: "Checking marketing expenses…",
  get_revenue_attribution: "Calculating channel revenue attribution…",
  get_integration_health: "Checking integration health…",
  get_api_errors: "Inspecting API & webhook error logs…",
  get_system_errors: "Inspecting API & webhook error logs…",
  get_automation_logs: "Reading automation & sync logs…",
  search_company_knowledge: "Searching company knowledge base…",
  get_business_knowledge: "Searching company knowledge base…",
  search_workspace: "Searching KC Workspace modules…",
  get_business_report: "Compiling live executive report…",
  navigate_to_page: "Locating workspace route…",
};

const TOOL_MODULE_META: Record<
  string,
  { module: string; permission: "all" | "ops" | "mgmt" | "pii" }
> = {
  get_workspace_overview: { module: "Overview Dashboard", permission: "all" },
  get_today_orders: { module: "All Orders", permission: "ops" },
  get_order_summary: { module: "All Orders", permission: "ops" },
  get_pending_orders: { module: "On Hold Orders", permission: "ops" },
  get_overdue_orders: { module: "Overdue Orders", permission: "ops" },
  get_unfulfilled_orders: { module: "Unfulfilled Orders", permission: "ops" },
  get_payment_pending_summary: { module: "Payment Pending", permission: "ops" },
  search_orders: { module: "All Orders", permission: "ops" },
  get_order_details: { module: "Order Detail Drawer", permission: "ops" },
  get_shopify_sales: { module: "Shopify Integration", permission: "ops" },
  search_products: { module: "App & Storefront Catalog", permission: "all" },
  get_product_details: { module: "App & Storefront Catalog", permission: "all" },
  get_inventory_status: { module: "App & Storefront Catalog", permission: "all" },
  get_customer_details: { module: "Audience & CRM", permission: "pii" },
  get_customer_purchase_history: { module: "Audience & CRM", permission: "pii" },
  get_team_directory: { module: "Team Directory", permission: "all" },
  get_employee_workload: { module: "Tasks & Updates", permission: "all" },
  get_employee_attendance: { module: "Attendance & Shifts", permission: "all" },
  get_employee_tasks: { module: "Tasks & Updates", permission: "all" },
  get_team_performance: { module: "Reports & Analytics", permission: "ops" },
  get_pending_tasks: { module: "Tasks & Updates", permission: "all" },
  get_content_calendar: { module: "Content Studio", permission: "all" },
  get_marketing_overview: { module: "Marketing Overview", permission: "all" },
  get_campaign_performance: { module: "Campaign Manager", permission: "all" },
  get_instagram_insights: { module: "Instagram Auto DM", permission: "all" },
  get_whatsapp_analytics: { module: "WhatsApp Automation", permission: "all" },
  get_unanswered_conversations: { module: "Unified Inbox", permission: "all" },
  get_email_campaign_reports: { module: "Email Marketing", permission: "all" },
  get_sms_campaign_reports: { module: "SMS Marketing", permission: "all" },
  get_voice_call_reports: { module: "AI Voice Calling", permission: "mgmt" },
  get_customer_segments: { module: "Audience & CRM", permission: "ops" },
  get_marketing_expenses: { module: "Marketing Reports", permission: "mgmt" },
  get_revenue_attribution: { module: "Marketing Reports", permission: "mgmt" },
  get_integration_health: { module: "Integrations & Settings", permission: "all" },
  get_system_errors: { module: "Activity & API Logs", permission: "mgmt" },
  get_automation_logs: { module: "Activity Logs", permission: "mgmt" },
  get_business_knowledge: { module: "Knowledge Studio", permission: "all" },
  search_workspace: { module: "Workspace Registry", permission: "all" },
  get_business_report: { module: "Reports & Analytics", permission: "ops" },
  navigate_to_page: { module: "Workspace Navigation", permission: "all" },
};

function isToolPermittedForRole(toolName: string, role: UserRole): boolean {
  const perm = TOOL_MODULE_META[toolName]?.permission || "all";
  if (perm === "all") return true;
  if (perm === "ops") return role !== "creative_staff";
  if (perm === "mgmt") return ["managing_director", "team_lead", "ecommerce_manager"].includes(role);
  if (perm === "pii") return canViewCustomerContactDetails(role);
  return true;
}

export function listWorkspaceToolsMetadata(role: UserRole) {
  return AI_TOOL_DEFINITIONS.map((t) => {
    const meta = TOOL_MODULE_META[t.function.name] || {
      module: "KC Workspace",
      permission: "all",
    };
    return {
      name: t.function.name,
      description: t.function.description,
      module: meta.module,
      required_permission: meta.permission,
      permitted: isToolPermittedForRole(t.function.name, role),
    };
  });
}

export function getGeminiFunctionDeclarationsForRole(role: UserRole): FunctionDeclaration[] {
  return AI_TOOL_DEFINITIONS.filter((t) => isToolPermittedForRole(t.function.name, role)).map(
    (t) => ({
      name: t.function.name,
      description: t.function.description,
      parametersJsonSchema: t.function.parameters,
    })
  );
}

const TOOL_ALIASES: Record<string, string> = {
  get_payment_pending_orders: "get_payment_pending_summary",
  get_inventory_summary: "get_inventory_status",
  get_instagram_analytics: "get_instagram_insights",
  get_unanswered_messages: "get_unanswered_conversations",
  get_email_reports: "get_email_campaign_reports",
  get_sms_reports: "get_sms_campaign_reports",
  get_customer_insights: "get_customer_details",
  get_api_errors: "get_system_errors",
  search_company_knowledge: "get_business_knowledge",
};

export async function executeWorkspaceTool(
  session: SessionContext,
  rawToolName: string,
  args: Record<string, unknown> = {},
  options?: {
    allowExternalPiiSharing?: boolean;
    allowExternalAnalyticsSharing?: boolean;
  }
): Promise<{ envelope: ToolEnvelope; trace: AiToolExecutionTrace }> {
  const toolName = TOOL_ALIASES[rawToolName] || rawToolName;
  const start = Date.now();
  const timestamp_ist = `${getIstBusinessDate()} (IST)`;
  const label = TOOL_ACTIVITY_LABELS[rawToolName] || TOOL_ACTIVITY_LABELS[toolName] || `Running ${rawToolName}…`;

  const wrap = (
    source: string,
    data: unknown,
    missing_data_warning?: string,
    ok = true
  ): { envelope: ToolEnvelope; trace: AiToolExecutionTrace } => {
    const duration_ms = Date.now() - start;
    const redacted = redactForLlmPayload(data);
    const envelope: ToolEnvelope = {
      ok,
      source,
      timestamp_ist,
      missing_data_warning,
      data: redacted,
    };
    const trace: AiToolExecutionTrace = {
      name: rawToolName,
      label,
      duration_ms,
      source,
      timestamp_ist,
      ok,
      summary: missing_data_warning || `${source} loaded (${duration_ms}ms)`,
      missing_data_warning,
    };
    return { envelope, trace };
  };

  try {
    const isCreative = session.user.role_id === "creative_staff";
    const isMgmt = ["managing_director", "team_lead", "ecommerce_manager"].includes(
      session.user.role_id
    );
    const allowExternalAnalytics = options?.allowExternalAnalyticsSharing !== false;
    const allowExternalPii = options?.allowExternalPiiSharing === true;
    const canSeeCustomerPii =
      allowExternalPii && canViewCustomerContactDetails(session.user.role_id);

    switch (toolName) {
      case "get_workspace_overview": {
        if (isCreative) {
          const [tasks, content] = await Promise.all([
            listTeamTasks(session),
            listContentStudio(session),
          ]);
          return wrap("Tasks & Content Studio", {
            role: session.user.role_id,
            tasks_total: tasks.tasks.length,
            open_tasks: tasks.tasks.filter((t) => t.status !== "completed").length,
            content_ideas: content.ideas.length,
          });
        }
        const [dash, mkt, tasks] = await Promise.all([
          getDashboardDataForSession(session),
          getMarketingOverviewMetrics(session),
          listTeamTasks(session),
        ]);
        return wrap("Dashboard + Marketing + Tasks", {
          business_date_ist: dash.business_date_ist,
          total_orders: dash.total_orders,
          unfulfilled_orders: dash.unfulfilled_orders,
          overdue_orders: dash.overdue_orders,
          on_hold_orders: dash.on_hold_orders,
          daily_completion_pct: dash.daily_completion_pct,
          total_order_value: isMgmt && allowExternalAnalytics ? dash.total_order_value : undefined,
          average_order_value: isMgmt && allowExternalAnalytics ? dash.average_order_value : undefined,
          open_tasks: tasks.tasks.filter((t) => t.status !== "completed").length,
          marketing_contacts: mkt.total_contacts,
          pending_inbox_replies: mkt.pending_customer_replies,
          shopify_connected: dash.integration_health.shopify_connected,
        });
      }

      case "get_today_orders": {
        if (isCreative) {
          return wrap("Order Desk", { restricted: true }, "Creative staff role cannot inspect order records.", false);
        }
        const todayIst = getIstBusinessDate();
        const allOrders = await listOrdersForSession(session, {});
        const todaysOrders = allOrders.filter(
          (o) => getIstBusinessDate(o.shopify_created_at) === todayIst
        );
        const byInternal: Record<string, number> = {};
        const byShopifyFulfillment: Record<string, number> = {};
        let revenue = 0;
        for (const o of todaysOrders) {
          byInternal[o.internal_status] = (byInternal[o.internal_status] || 0) + 1;
          byShopifyFulfillment[o.shopify_fulfillment_status] =
            (byShopifyFulfillment[o.shopify_fulfillment_status] || 0) + 1;
          revenue += Number(o.total_amount || 0);
        }
        return wrap("Today's Orders (Midnight-Midnight IST)", {
          business_date_ist: todayIst,
          todays_count: todaysOrders.length,
          todays_internal_status_breakdown: byInternal,
          todays_shopify_fulfillment_breakdown: byShopifyFulfillment,
          todays_value_inr: isMgmt && allowExternalAnalytics ? Math.round(revenue) : undefined,
          sample_orders: todaysOrders.slice(0, 12).map((o) => ({
            order_number: o.shopify_order_number,
            internal_status: o.internal_status,
            shopify_fulfillment_status: o.shopify_fulfillment_status,
            shopify_payment_status: o.shopify_payment_status,
            priority: o.priority,
            created_at: o.shopify_created_at,
          })),
        });
      }

      case "get_business_report": {
        if (isCreative) {
          return wrap("Reports & Analytics", { restricted: true }, "Creative staff role cannot access executive reports.", false);
        }
        const [dash, mkt, tasks, att] = await Promise.all([
          getDashboardDataForSession(session),
          getMarketingOverviewMetrics(session),
          listTeamTasks(session),
          listAttendanceSessions(session, getIstBusinessDate()),
        ]);
        return wrap("KC Workspace Executive Business Report (IST)", {
          business_date_ist: dash.business_date_ist,
          orders: {
            total_orders: dash.total_orders,
            todays_new_orders: dash.todays_new_orders,
            unfulfilled_orders: dash.unfulfilled_orders,
            partially_fulfilled_orders: dash.partially_fulfilled_orders,
            overdue_orders: dash.overdue_orders,
            on_hold_orders: dash.on_hold_orders,
            fulfilled_today: dash.fulfilled_today,
            completed_today_internal: dash.completed_today_internal,
            daily_completion_pct: dash.daily_completion_pct,
            pending_reason_breakdown: dash.pending_reason_breakdown,
          },
          financials_inr:
            isMgmt && allowExternalAnalytics
              ? {
                  total_order_value: dash.total_order_value,
                  average_order_value: dash.average_order_value,
                  pending_order_value: dash.pending_order_value,
                  marketing_attributed_revenue: mkt.campaign_attributed_revenue_inr,
                  marketing_expenses: mkt.marketing_expenses_inr,
                }
              : undefined,
          team: {
            online_today_count: att.sessions.filter((s) => !s.logout_at).length,
            open_tasks: tasks.tasks.filter((t) => t.status !== "completed").length,
          },
          marketing: {
            active_campaigns: mkt.active_campaigns,
            pending_inbox_replies: mkt.pending_customer_replies,
            messages_sent: mkt.messages_sent,
          },
        });
      }

      case "get_order_summary": {
        if (isCreative) {
          return wrap("Order Desk", { restricted: true }, "Creative staff role cannot inspect order records.", false);
        }
        const dash = await getDashboardDataForSession(session);
        return wrap("Orders Summary", {
          total_orders: dash.total_orders,
          active_orders: dash.active_orders,
          cancelled_orders: dash.cancelled_orders,
          todays_new_orders: dash.todays_new_orders,
          unfulfilled_orders: dash.unfulfilled_orders,
          partially_fulfilled_orders: dash.partially_fulfilled_orders,
          payment_pending_orders: dash.payment_pending_orders,
          fulfilled_today: dash.fulfilled_today,
          completed_today_internal: dash.completed_today_internal,
          overdue_orders: dash.overdue_orders,
          on_hold_orders: dash.on_hold_orders,
          daily_completion_pct: dash.daily_completion_pct,
          aging_buckets: dash.aging_buckets,
          total_order_value_inr: isMgmt && allowExternalAnalytics ? dash.total_order_value : undefined,
          average_order_value_inr: isMgmt && allowExternalAnalytics ? dash.average_order_value : undefined,
        });
      }

      case "get_pending_orders": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const [allActive, onHoldOrders, dash] = await Promise.all([
          listOrdersForSession(session, {}),
          listOrdersForSession(session, { internalStatus: "on_hold" }),
          getDashboardDataForSession(session),
        ]);
        const internalPending = allActive.filter(
          (o) => !o.is_cancelled && o.internal_status !== "completed"
        );
        return wrap("Pending & On-Hold Internal Orders (Distinct from Shopify Fulfillment)", {
          note: "Internal processing status (Unassigned/Processing/Packing/Ready to Dispatch/On Hold) is strictly separate from Shopify fulfillment_status.",
          internal_pending_total: internalPending.length,
          on_hold_total: onHoldOrders.length,
          reason_breakdown: dash.pending_reason_breakdown,
          sample: internalPending.slice(0, 12).map((o) => ({
            order_number: o.shopify_order_number,
            internal_status: o.internal_status,
            shopify_fulfillment_status: o.shopify_fulfillment_status,
            shopify_payment_status: o.shopify_payment_status,
            priority: o.priority,
            total_amount: isMgmt && allowExternalAnalytics ? o.total_amount : undefined,
            created_at: o.shopify_created_at,
          })),
        });
      }

      case "get_overdue_orders": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const orders = await listOrdersForSession(session, { overdueOnly: true });
        return wrap("Overdue Orders", {
          count: orders.length,
          orders: orders.slice(0, 15).map((o) => ({
            id: o.id,
            order_number: o.shopify_order_number,
            internal_status: o.internal_status,
            shopify_fulfillment_status: o.shopify_fulfillment_status,
            priority: o.priority,
            created_at: o.shopify_created_at,
          })),
        });
      }

      case "get_unfulfilled_orders": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const orders = await listOrdersForSession(session, { fulfillmentStatus: "unfulfilled" });
        return wrap("Unfulfilled Orders", {
          count: orders.length,
          orders: orders.slice(0, 15).map((o) => ({
            order_number: o.shopify_order_number,
            internal_status: o.internal_status,
            payment_status: o.shopify_payment_status,
            created_at: o.shopify_created_at,
          })),
        });
      }

      case "get_payment_pending_summary": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const dash = await getDashboardDataForSession(session);
        return wrap("Payment Pending Summary", {
          payment_pending_orders: dash.payment_pending_orders,
          pending_order_value_inr: isMgmt ? dash.pending_order_value : undefined,
        });
      }

      case "search_orders": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const q = String(args.query || "").trim();
        const orders = await listOrdersForSession(session, { search: q });
        return wrap("Order Search", {
          query: q,
          matches: orders.slice(0, 12).map((o) => ({
            id: o.id,
            order_number: o.shopify_order_number,
            customer_name: canSeeCustomerPii ? o.customer_name : "Redacted",
            internal_status: o.internal_status,
            shopify_fulfillment_status: o.shopify_fulfillment_status,
            payment_status: o.shopify_payment_status,
            total_amount: isMgmt ? o.total_amount : undefined,
            created_at: o.shopify_created_at,
          })),
        });
      }

      case "get_order_details": {
        if (isCreative) return wrap("Orders", { restricted: true }, "Restricted for creative role.", false);
        const key = String(args.order_id_or_number || "").trim();
        const matches = await listOrdersForSession(session, { search: key });
        const target = matches[0];
        if (!target) return wrap("Order Detail", { found: false }, `No order found matching "${key}".`);
        const detail = await getOrderDetailForSession(session, target.id);
        return wrap("Order Detail", {
          order_number: detail?.order.shopify_order_number,
          internal_status: detail?.order.internal_status,
          shopify_fulfillment_status: detail?.order.shopify_fulfillment_status,
          payment_status: detail?.order.shopify_payment_status,
          items_count: detail?.order.items?.length || 0,
          notes_count: detail?.notes.length || 0,
          history: detail?.history.slice(0, 5),
        });
      }

      case "get_shopify_sales": {
        if (isCreative) return wrap("Shopify", { restricted: true }, "Restricted for creative role.", false);
        const [dash, integ] = await Promise.all([
          getDashboardDataForSession(session),
          getIntegrationsAndSettings(session),
        ]);
        return wrap("Shopify Sales & Sync", {
          shopify_connected: dash.integration_health.shopify_connected,
          last_sync: dash.integration_health.shopify_last_sync,
          shopify_status: dash.integration_health.shopify_status,
          store_domain: integ.shopifyStore?.shop_domain || null,
          total_orders: dash.total_orders,
          total_order_value_inr: isMgmt ? dash.total_order_value : undefined,
          paid_order_value_inr: isMgmt ? dash.paid_order_value : undefined,
          fulfilled_today: dash.fulfilled_today,
        });
      }

      case "search_products":
      case "get_product_details":
      case "get_inventory_status": {
        const sf = await getPublicStorefrontData(session.isDevFixture);
        const q = String(args.query || args.product_query || "").trim().toLowerCase();
        const filtered = q
          ? sf.products.filter((p) => `${p.title} ${p.product_type || ""}`.toLowerCase().includes(q))
          : sf.products;
        return wrap("Storefront & Shopify Catalog", {
          shopify_connected: sf.shopifyConnected,
          total_catalog_items: sf.products.length,
          products: filtered.slice(0, 15).map((p) => ({
            id: p.id,
            title: p.title,
            price: p.price_min,
            category: p.product_type,
            in_stock: p.available_for_sale,
          })),
        });
      }

      case "get_customer_details":
      case "get_customer_purchase_history": {
        if (!canSeeCustomerPii) {
          return wrap("CRM", { restricted: true }, "Insufficient permissions to view customer PII.", false);
        }
        const q = String(args.query || "").trim().toLowerCase();
        const { contacts } = await listMarketingContactsAndSegments(session);
        const found = contacts.filter((c) =>
          `${c.full_name} ${c.email || ""} ${c.phone_e164 || ""}`.toLowerCase().includes(q)
        );
        return wrap("Customer CRM", {
          matches: found.slice(0, 8).map((c) => ({
            full_name: c.full_name,
            lifecycle_stage: c.lifecycle_stage,
            total_orders: c.total_orders,
            total_spent_inr: c.total_spent,
            preferred_language: c.preferred_language,
            whatsapp_opt_in: c.whatsapp_opt_in,
          })),
        });
      }

      case "get_team_directory": {
        const team = await listTeamProfiles(session);
        return wrap("Team Directory", {
          members: team.profiles.map((p) => ({
            id: p.id,
            full_name: p.full_name,
            job_title: p.job_title,
            role_id: p.role_id,
            is_active: p.is_active,
          })),
        });
      }

      case "get_employee_workload":
      case "get_team_performance": {
        const [dash, tasks] = await Promise.all([
          getDashboardDataForSession(session),
          listTeamTasks(session),
        ]);
        const openByPerson: Record<string, number> = {};
        for (const t of tasks.tasks.filter((tk) => tk.status !== "completed")) {
          const name = t.assigned_to_name || "Unassigned";
          openByPerson[name] = (openByPerson[name] || 0) + 1;
        }
        return wrap("Team Workload & Performance", {
          order_processing_staff: dash.staff_performance,
          open_tasks_by_person: openByPerson,
          total_open_tasks: tasks.tasks.filter((tk) => tk.status !== "completed").length,
        });
      }

      case "get_employee_attendance": {
        if (!isMgmt && session.user.role_id === "staff") {
          const { sessions } = await listAttendanceSessions(session, getIstBusinessDate());
          const mine = sessions.filter((s) => s.user_id === session.user.id);
          return wrap("My Attendance Today", { sessions: mine });
        }
        const { sessions } = await listAttendanceSessions(session, getIstBusinessDate());
        return wrap("Team Attendance Today (IST)", {
          online_count: sessions.filter((s) => !s.logout_at).length,
          sessions: sessions.map((s) => ({
            user_name: s.user_name,
            job_title: s.job_title,
            login_at: s.login_at,
            logout_at: s.logout_at,
            duration_minutes: s.duration_minutes,
          })),
        });
      }

      case "get_employee_tasks":
      case "get_pending_tasks": {
        const { tasks } = await listTeamTasks(session);
        const emp = String(args.employee_name || "").trim().toLowerCase();
        const filtered = tasks.filter((t) => {
          if (toolName === "get_pending_tasks" && t.status === "completed") return false;
          if (emp && !(t.assigned_to_name || "").toLowerCase().includes(emp)) return false;
          return true;
        });
        return wrap("Team Tasks", {
          count: filtered.length,
          tasks: filtered.slice(0, 15).map((t) => ({
            title: t.title,
            status: t.status,
            priority: t.priority,
            assigned_to: t.assigned_to_name,
            update_requested: t.update_requested,
            due_at: t.due_at,
          })),
        });
      }

      case "get_content_calendar": {
        const [studio, social] = await Promise.all([
          listContentStudio(session),
          listSocialPosts(session),
        ]);
        return wrap("Content Studio & Social Calendar", {
          content_ideas: studio.ideas.slice(0, 10).map((i) => ({
            title: i.title,
            stage: i.stage,
            platform: i.platform,
            format: i.format,
          })),
          scheduled_social_posts: social.slice(0, 10).map((s) => ({
            title: s.title,
            platform: s.platform,
            stage: s.stage,
            scheduled_for: s.scheduled_for,
          })),
        });
      }

      case "get_marketing_overview":
      case "get_marketing_expenses":
      case "get_revenue_attribution": {
        const mkt = await getMarketingOverviewMetrics(session);
        return wrap("Marketing Overview & Attribution", {
          total_conversations: mkt.total_conversations,
          pending_customer_replies: mkt.pending_customer_replies,
          active_campaigns: mkt.active_campaigns,
          messages_sent: mkt.messages_sent,
          messages_delivered: mkt.messages_delivered,
          messages_failed: mkt.messages_failed,
          total_contacts: isCreative ? 0 : mkt.total_contacts,
          marketing_expenses_inr: isMgmt ? mkt.marketing_expenses_inr : undefined,
          attributed_revenue_inr: isMgmt ? mkt.campaign_attributed_revenue_inr : undefined,
          cost_per_conversion_inr: isMgmt ? mkt.estimated_cost_per_conversion_inr : undefined,
          channel_breakdown: mkt.channel_breakdown,
        });
      }

      case "get_campaign_performance":
      case "get_email_campaign_reports":
      case "get_sms_campaign_reports": {
        const campaigns = await listMarketingCampaigns(session);
        const filterCh =
          toolName === "get_email_campaign_reports"
            ? "email"
            : toolName === "get_sms_campaign_reports"
              ? "sms"
              : null;
        const subset = filterCh ? campaigns.filter((c) => c.channel === filterCh) : campaigns;
        return wrap("Marketing Campaigns", {
          count: subset.length,
          campaigns: subset.slice(0, 12).map((c) => ({
            name: c.name,
            channel: c.channel,
            status: c.status,
            sent_count: c.sent_count,
            failed_count: c.failed_count,
            attributed_revenue_inr: isMgmt ? c.attributed_revenue_inr : undefined,
          })),
        });
      }

      case "get_instagram_insights": {
        const ig = await listInstagramAutomation(session);
        return wrap("Instagram Auto DM Insights", {
          rules_count: ig.rules.length,
          active_rules: ig.rules.filter((r) => r.is_active).length,
          recent_traces: ig.logs.slice(0, 8).map((l) => ({
            sender: l.sender_handle,
            trigger: l.trigger_type,
            status: l.status,
            action: l.executed_action,
          })),
        });
      }

      case "get_whatsapp_analytics": {
        const integ = await getIntegrationsAndSettings(session);
        return wrap("WhatsApp Cloud & Delivery Analytics", {
          whatsapp_dry_run: integ.settings.whatsapp_config.dry_run,
          recipients_count: integ.recipients.length,
          queue_total: integ.queue.length,
          queue_failed: integ.queue.filter((q) => q.status === "failed").length,
          templates: integ.templates.length,
        });
      }

      case "get_unanswered_conversations": {
        const inbox = await listInboxThreads(session);
        const pending = inbox.conversations.filter(
          (c) => c.status === "open" || c.status === "pending"
        );
        return wrap("Unified Inbox Unanswered Threads", {
          pending_count: pending.length,
          threads: pending.slice(0, 12).map((c) => ({
            channel: c.channel,
            status: c.status,
            contact_name: canSeeCustomerPii ? c.contact?.full_name || "Customer" : "Customer",
            preview: c.last_message_preview,
          })),
        });
      }

      case "get_voice_call_reports": {
        if (!isMgmt) return wrap("AI Voice", { restricted: true }, "Management permission required.", false);
        const voice = await listVoiceStudioData(session);
        return wrap("AI Voice Studio Reports", {
          agents_count: voice.agents.length,
          calls_count: voice.calls.length,
          recent_calls: voice.calls.slice(0, 10),
        });
      }

      case "get_customer_segments": {
        if (isCreative) return wrap("CRM", { restricted: true }, "Restricted for creative role.", false);
        const crm = await listMarketingContactsAndSegments(session);
        return wrap("CRM Dynamic Segments", {
          total_contacts: crm.contacts.length,
          segments: crm.segments.map((s) => ({
            name: s.name,
            member_count: s.member_count || 0,
            description: s.description,
          })),
        });
      }

      case "get_integration_health": {
        const [dash, providers] = await Promise.all([
          getDashboardDataForSession(session),
          listMarketingProviders(session),
        ]);
        return wrap("Integration Health", {
          shopify_connected: dash.integration_health.shopify_connected,
          shopify_status: dash.integration_health.shopify_status,
          whatsapp_configured: dash.integration_health.whatsapp_configured,
          whatsapp_dry_run: dash.integration_health.whatsapp_dry_run,
          marketing_providers: providers.map((p) => ({
            key: p.provider_key,
            name: p.display_name,
            status: p.status,
            mode: p.config?.connection_mode || "api",
            last_error: p.last_error,
          })),
        });
      }

      case "get_system_errors": {
        if (!isMgmt) return wrap("System Errors", { restricted: true }, "Management permission required.", false);
        const [mktLogs, integ] = await Promise.all([
          listMarketingApiLogs(session),
          getIntegrationsAndSettings(session),
        ]);
        return wrap("System & API Errors", {
          marketing_failed_logs: mktLogs.filter((l) => l.status === "failed").slice(0, 10),
          sync_errors: integ.syncLogs.filter((s) => s.status === "failed").slice(0, 8),
          notification_failures: integ.queue.filter((q) => q.status === "failed").slice(0, 8),
        });
      }

      case "get_automation_logs": {
        if (!isMgmt) return wrap("Audit Logs", { restricted: true }, "Management permission required.", false);
        const [audit, integ] = await Promise.all([
          listAuditLogs(session, 15),
          getIntegrationsAndSettings(session),
        ]);
        return wrap("Audit & Sync Logs", {
          recent_audit: audit.slice(0, 12),
          recent_syncs: integ.syncLogs.slice(0, 8),
        });
      }

      case "get_business_knowledge": {
        const q = String(args.query || "").trim() || "KC Workspace operations";
        const kb = await retrieveKnowledgeContext(session, q, 5);
        return wrap("Company Knowledge Base (RAG)", {
          hits: kb.hits.map((h) => ({
            title: h.title,
            collection: h.collection,
            score: h.score,
            reference: h.wrappedReference,
          })),
        });
      }

      case "search_workspace": {
        const q = String(args.query || "");
        const mods = searchWorkspaceModules(q, session.user.role_id);
        return wrap("Workspace Intelligence Registry", {
          modules: mods.slice(0, 12).map((m) => ({
            name: m.name,
            category: m.category,
            route: m.route,
            description: m.description,
          })),
        });
      }

      case "navigate_to_page": {
        const target = String(args.target || "").trim();
        const mods = searchWorkspaceModules(target, session.user.role_id);
        return wrap("Workspace Navigation", {
          matches: mods.slice(0, 5).map((m) => ({ name: m.name, route: m.route, category: m.category })),
        });
      }

      default:
        return wrap("Unknown Tool", { tool: toolName }, `Unsupported tool "${toolName}".`, false);
    }
  } catch (err) {
    return wrap(
      toolName,
      { error: err instanceof Error ? err.message : "Tool execution failed" },
      err instanceof Error ? err.message : "Tool execution failed",
      false
    );
  }
}
