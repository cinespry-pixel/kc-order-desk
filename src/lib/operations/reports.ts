import ExcelJS from "exceljs";
import { getIstBusinessDate, isOrderOverdue } from "@/lib/timezone";
import type {
  DashboardMetrics,
  Order,
  PendingReason,
  StaffMember,
} from "@/lib/types";

export function buildDailyClosingReportText(
  metrics: DashboardMetrics,
  options: { slotTitle?: string } = {}
): string {
  const title = options.slotTitle || "KC ORDER DESK — DAILY CLOSING REPORT";
  const totalAssigned = metrics.staff_performance.reduce(
    (s, row) => s + row.assigned_total,
    0
  );
  const completed = metrics.staff_performance.reduce(
    (s, row) => s + row.completed_count,
    0
  );
  const remaining = metrics.staff_performance.reduce(
    (s, row) => s + row.remaining_count,
    0
  );
  const completionPct =
    totalAssigned > 0 ? ((completed / totalAssigned) * 100).toFixed(1) : "100.0";

  const staffLines = metrics.staff_performance
    .map((s) => `${s.full_name}: ${s.completed_count}/${s.assigned_total}`)
    .join("\n");

  const reasonLines =
    metrics.pending_reason_breakdown.length > 0
      ? metrics.pending_reason_breakdown
          .map((r) => `${r.label}: ${r.count}`)
          .join("\n")
      : "None";

  return [
    title,
    `Date (IST): ${metrics.business_date_ist}`,
    "",
    `Today's new orders: ${metrics.todays_new_orders}`,
    `Previous pending: ${metrics.previous_pending_orders}`,
    `Total assigned: ${totalAssigned}`,
    `Fulfilled / Completed: ${completed}`,
    `Remaining: ${remaining}`,
    `Overdue: ${metrics.overdue_orders}`,
    `Completion: ${completionPct}%`,
    "",
    "Staff Performance:",
    staffLines || "No active staff assignments",
    "",
    "Pending Reasons:",
    reasonLines,
    "",
    "Remaining orders will carry forward to the next working day.",
  ].join("\n");
}

export function buildMorningManagementReportText(metrics: DashboardMetrics): string {
  const totalDailyWorkload = metrics.todays_new_orders + metrics.previous_pending_orders;
  return [
    "KC ORDER DESK — MORNING OPERATIONS REPORT",
    `Date (IST): ${metrics.business_date_ist}`,
    "",
    `Today's new orders: ${metrics.todays_new_orders}`,
    `Previous pending orders: ${metrics.previous_pending_orders}`,
    `Total daily workload: ${totalDailyWorkload}`,
    `Unfulfilled in Shopify: ${metrics.unfulfilled_orders}`,
    `Overdue orders: ${metrics.overdue_orders}`,
    "",
    "Auto-allocation runs at 09:05 IST.",
  ].join("\n");
}

export function buildStaffReportText(params: {
  staff: StaffMember;
  orders: Order[];
  mode: "allocation" | "reminder";
  slotLabel?: string;
  dashboardUrl: string;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const mine = params.orders.filter(
    (o) => !o.is_cancelled && o.assigned_staff_id === params.staff.id
  );
  const completed = mine.filter((o) => o.internal_status === "completed").length;
  const remaining = mine.filter(
    (o) =>
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  );
  const overdue = remaining.filter((o) =>
    isOrderOverdue(
      o.due_at,
      o.internal_status,
      o.is_cancelled,
      o.shopify_fulfillment_status,
      now
    )
  ).length;
  const onHold = remaining.filter((o) => o.internal_status === "on_hold").length;

  const header =
    params.mode === "allocation"
      ? "KC ORDER DESK — DAILY ALLOCATION"
      : `KC ORDER DESK — ${params.slotLabel || "PENDING ORDER REMINDER"}`;

  return [
    header,
    `Staff: ${params.staff.profile?.full_name || params.staff.staff_code} (${getIstBusinessDate(now)})`,
    `Assigned Total: ${mine.length} (Target: ${params.staff.daily_target})`,
    `Completed: ${completed}`,
    `Remaining: ${remaining.length}`,
    `On Hold: ${onHold}`,
    `Overdue: ${overdue}`,
    `Workbench: ${params.dashboardUrl}/workspace`,
  ].join("\n");
}

export function generateOrdersCsv(
  orders: Order[],
  pendingReasons: PendingReason[]
): string {
  const reasonMap = new Map(pendingReasons.map((r) => [r.code, r.label]));
  const headers = [
    "Order Number",
    "Shopify Order ID",
    "Business Date (IST)",
    "Created At (UTC)",
    "Customer Name",
    "Currency",
    "Total Amount",
    "Shopify Payment Status",
    "Shopify Fulfillment Status",
    "Internal Operational Status",
    "Priority",
    "Assigned Staff",
    "Hold Reason",
    "Carried Forward Count",
    "Cancelled",
  ];

  const escape = (val: unknown) => {
    const str = String(val ?? "");
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = orders.map((o) =>
    [
      o.shopify_order_number,
      o.shopify_order_id,
      o.business_date,
      o.shopify_created_at,
      o.customer_name,
      o.currency,
      o.total_amount.toFixed(2),
      o.shopify_payment_status,
      o.shopify_fulfillment_status,
      o.internal_status,
      o.priority,
      o.assigned_staff_name || "Unassigned",
      o.hold_reason_code ? reasonMap.get(o.hold_reason_code) || o.hold_reason_code : "",
      o.carried_forward_count,
      o.is_cancelled ? "Yes" : "No",
    ]
      .map(escape)
      .join(",")
  );

  return [headers.map(escape).join(","), ...rows].join("\n");
}

export async function generateOrdersExcelBuffer(
  orders: Order[],
  metrics: DashboardMetrics,
  pendingReasons: PendingReason[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "KC Order Desk — K. Chinnadurai & Co.";
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet("Executive Summary");
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 34 },
    { header: "Value", key: "value", width: 22 },
  ];
  summarySheet.addRows([
    { metric: "Business Date (IST)", value: metrics.business_date_ist },
    { metric: "Total Orders (Period)", value: metrics.total_orders },
    { metric: "Today's New Orders", value: metrics.todays_new_orders },
    { metric: "Previous Pending Orders", value: metrics.previous_pending_orders },
    { metric: "Remaining Daily Workload", value: metrics.remaining_daily_workload },
    { metric: "Completed Today (Internal)", value: metrics.completed_today_internal },
    { metric: "Fulfilled Today (Shopify)", value: metrics.fulfilled_today },
    { metric: "Overdue Orders", value: metrics.overdue_orders },
    { metric: "On Hold Orders", value: metrics.on_hold_orders },
    { metric: "Daily Completion %", value: `${metrics.daily_completion_pct}%` },
  ]);

  const staffSheet = workbook.addWorksheet("Staff Performance");
  staffSheet.columns = [
    { header: "Staff Code", key: "staff_code", width: 14 },
    { header: "Staff Name", key: "full_name", width: 24 },
    { header: "Daily Target", key: "daily_target", width: 14 },
    { header: "Assigned Total", key: "assigned_total", width: 15 },
    { header: "Completed", key: "completed_count", width: 12 },
    { header: "Remaining", key: "remaining_count", width: 12 },
    { header: "Overdue", key: "overdue_count", width: 12 },
    { header: "On Hold", key: "on_hold_count", width: 12 },
    { header: "Completion %", key: "completion_pct", width: 14 },
    { header: "Avg Processing (hrs)", key: "avg_processing_hours", width: 20 },
  ];
  staffSheet.addRows(metrics.staff_performance);

  const reasonMap = new Map(pendingReasons.map((r) => [r.code, r.label]));
  const ordersSheet = workbook.addWorksheet("Orders Ledger");
  ordersSheet.columns = [
    { header: "Order #", key: "order_number", width: 14 },
    { header: "Business Date (IST)", key: "business_date", width: 18 },
    { header: "Customer", key: "customer_name", width: 24 },
    { header: "Amount", key: "total_amount", width: 14 },
    { header: "Currency", key: "currency", width: 10 },
    { header: "Shopify Payment", key: "payment_status", width: 18 },
    { header: "Shopify Fulfillment", key: "fulfillment_status", width: 20 },
    { header: "Internal Status", key: "internal_status", width: 18 },
    { header: "Priority", key: "priority", width: 12 },
    { header: "Assigned Staff", key: "staff", width: 22 },
    { header: "Hold Reason", key: "hold_reason", width: 28 },
  ];
  ordersSheet.addRows(
    orders.map((o) => ({
      order_number: o.shopify_order_number,
      business_date: o.business_date,
      customer_name: o.customer_name,
      total_amount: o.total_amount,
      currency: o.currency,
      payment_status: o.shopify_payment_status,
      fulfillment_status: o.shopify_fulfillment_status,
      internal_status: o.internal_status,
      priority: o.priority,
      staff: o.assigned_staff_name || "Unassigned",
      hold_reason: o.hold_reason_code
        ? reasonMap.get(o.hold_reason_code) || o.hold_reason_code
        : "",
    }))
  );

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
