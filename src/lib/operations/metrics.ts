import {
  getHoursElapsed,
  getIstBusinessDate,
  isOrderOverdue,
  shiftIstDateDays,
} from "@/lib/timezone";
import type {
  AuditLog,
  DashboardMetrics,
  NotificationQueueItem,
  Order,
  PendingReason,
  ShopifyStore,
  StaffMember,
  StaffPerformanceRow,
} from "@/lib/types";

export function computeDashboardMetrics(params: {
  orders: Order[];
  staff: StaffMember[];
  pendingReasons: PendingReason[];
  auditLogs: AuditLog[];
  shopifyStore: ShopifyStore | null;
  queue: NotificationQueueItem[];
  whatsappDryRun: boolean;
  whatsappConfigured: boolean;
  dateFrom?: string;
  dateTo?: string;
  now?: Date;
}): DashboardMetrics {
  const now = params.now ?? new Date();
  const todayIst = getIstBusinessDate(now);
  const { dateFrom, dateTo } = params;

  const filteredOrders = params.orders.filter((o) => {
    if (dateFrom && o.business_date < dateFrom) return false;
    if (dateTo && o.business_date > dateTo) return false;
    return true;
  });

  const activeOrders = filteredOrders.filter((o) => !o.is_cancelled);
  const cancelledOrdersCount = filteredOrders.length - activeOrders.length;
  const currency = activeOrders[0]?.currency || params.orders[0]?.currency || "INR";

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const totalOrderValue = round2(
    activeOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  );
  const averageOrderValue =
    activeOrders.length > 0 ? round2(totalOrderValue / activeOrders.length) : 0;
  const todaysOrderValue = round2(
    params.orders
      .filter((o) => !o.is_cancelled && o.business_date === todayIst)
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  );
  const paidOrderValue = round2(
    activeOrders
      .filter((o) => o.shopify_payment_status === "paid")
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  );
  const pendingOrderValue = round2(
    activeOrders
      .filter(
        (o) =>
          o.shopify_payment_status === "pending" ||
          o.shopify_payment_status === "partially_paid" ||
          o.shopify_payment_status === "authorized"
      )
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  );
  const unfulfilledOrderValue = round2(
    activeOrders
      .filter(
        (o) =>
          o.shopify_fulfillment_status === "unfulfilled" ||
          o.shopify_fulfillment_status === "partial"
      )
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
  );

  const todaysNewOrders = params.orders.filter(
    (o) => !o.is_cancelled && o.business_date === todayIst
  ).length;

  const previousPendingOrders = params.orders.filter(
    (o) =>
      !o.is_cancelled &&
      o.business_date < todayIst &&
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  ).length;

  const unfulfilledOrders = activeOrders.filter(
    (o) => o.shopify_fulfillment_status === "unfulfilled"
  ).length;

  const partiallyFulfilledOrders = activeOrders.filter(
    (o) => o.shopify_fulfillment_status === "partial"
  ).length;

  const paymentPendingOrders = activeOrders.filter(
    (o) =>
      o.shopify_payment_status === "pending" ||
      o.shopify_payment_status === "partially_paid" ||
      o.shopify_payment_status === "authorized"
  ).length;

  const completedTodayInternal = params.orders.filter(
    (o) =>
      !o.is_cancelled &&
      o.internal_status === "completed" &&
      o.completed_at &&
      getIstBusinessDate(o.completed_at) === todayIst
  ).length;

  const fulfilledToday = params.orders.filter(
    (o) =>
      !o.is_cancelled &&
      o.shopify_fulfillment_status === "fulfilled" &&
      o.dispatch_confirmed_at &&
      getIstBusinessDate(o.dispatch_confirmed_at) === todayIst
  ).length;

  const overdueOrders = activeOrders.filter((o) =>
    isOrderOverdue(
      o.due_at,
      o.internal_status,
      o.is_cancelled,
      o.shopify_fulfillment_status,
      now
    )
  ).length;

  const onHoldOrders = activeOrders.filter(
    (o) => o.internal_status === "on_hold"
  ).length;

  const remainingDailyWorkload = params.orders.filter(
    (o) =>
      !o.is_cancelled &&
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  ).length;

  const totalDailyPool = remainingDailyWorkload + completedTodayInternal;
  const dailyCompletionPct =
    totalDailyPool > 0
      ? Math.round((completedTodayInternal / totalDailyPool) * 1000) / 10
      : 0;

  // Staff performance without double-counting
  const staffPerformance: StaffPerformanceRow[] = params.staff.map((sm) => {
    const staffOrders = activeOrders.filter((o) => o.assigned_staff_id === sm.id);
    const completed = staffOrders.filter((o) => o.internal_status === "completed");
    const remaining = staffOrders.filter(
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
    );
    const onHold = remaining.filter((o) => o.internal_status === "on_hold");

    const avgHours =
      completed.length > 0
        ? Math.round(
            (completed.reduce((sum, o) => {
              const start = o.assigned_at || o.shopify_created_at;
              const end = o.completed_at || o.last_status_updated_at;
              const diff = Math.max(
                0.2,
                (new Date(end).getTime() - new Date(start).getTime()) / 3600000
              );
              return sum + diff;
            }, 0) /
              completed.length) *
              10
          ) / 10
        : 0;

    const assignedTotal = staffOrders.length;
    const pct =
      assignedTotal > 0
        ? Math.round((completed.length / assignedTotal) * 1000) / 10
        : 0;

    return {
      staff_id: sm.id,
      staff_code: sm.staff_code,
      full_name: sm.profile?.full_name || sm.staff_code,
      is_available: sm.is_available,
      daily_target: sm.daily_target,
      assigned_total: assignedTotal,
      completed_count: completed.length,
      remaining_count: remaining.length,
      overdue_count: overdue.length,
      on_hold_count: onHold.length,
      completion_pct: pct,
      avg_processing_hours: avgHours,
    };
  });

  // Aging buckets for open orders
  const openOrders = activeOrders.filter(
    (o) =>
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  );
  const buckets = [
    { bucket: "0-12h", min: 0, max: 12, count: 0 },
    { bucket: "12-24h", min: 12, max: 24, count: 0 },
    { bucket: "24-48h", min: 24, max: 48, count: 0 },
    { bucket: "48-72h", min: 48, max: 72, count: 0 },
    { bucket: "72h+", min: 72, max: Infinity, count: 0 },
  ];
  for (const o of openOrders) {
    const hrs = getHoursElapsed(o.shopify_created_at, now);
    const b = buckets.find((x) => hrs >= x.min && hrs < x.max);
    if (b) b.count += 1;
  }

  // 7-day fulfillment trends
  const trends: DashboardMetrics["fulfillment_trends"] = [];
  for (let i = 6; i >= 0; i--) {
    const d = shiftIstDateDays(todayIst, -i);
    const dayNew = params.orders.filter(
      (o) => !o.is_cancelled && o.business_date === d
    ).length;
    const dayCompleted = params.orders.filter(
      (o) =>
        !o.is_cancelled &&
        o.internal_status === "completed" &&
        o.completed_at &&
        getIstBusinessDate(o.completed_at) === d
    ).length;
    const dayPending = params.orders.filter(
      (o) =>
        !o.is_cancelled &&
        o.business_date <= d &&
        (o.internal_status !== "completed" ||
          (o.completed_at && getIstBusinessDate(o.completed_at) > d))
    ).length;

    trends.push({
      date: d,
      label: d.slice(5),
      new_orders: dayNew,
      completed: dayCompleted,
      pending: dayPending,
    });
  }

  // Pending reasons breakdown
  const reasonMap = new Map<string, number>();
  for (const o of activeOrders) {
    if (o.internal_status === "on_hold" && o.hold_reason_code) {
      reasonMap.set(
        o.hold_reason_code,
        (reasonMap.get(o.hold_reason_code) || 0) + 1
      );
    }
  }
  const pendingReasonBreakdown = params.pendingReasons
    .map((r) => ({
      code: r.code,
      label: r.label,
      count: reasonMap.get(r.code) || 0,
    }))
    .filter((r) => r.count > 0);

  // Priority orders (urgent/high or overdue, oldest first)
  const priorityWeight: Record<string, number> = {
    urgent: 4,
    high: 3,
    normal: 2,
    low: 1,
  };
  const priorityOrders = [...openOrders]
    .sort((a, b) => {
      const wDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
      if (wDiff !== 0) return wDiff;
      return new Date(a.shopify_created_at).getTime() - new Date(b.shopify_created_at).getTime();
    })
    .slice(0, 8);

  return {
    business_date_ist: todayIst,
    currency,
    total_orders: filteredOrders.length,
    active_orders: activeOrders.length,
    cancelled_orders: cancelledOrdersCount,
    total_order_value: totalOrderValue,
    average_order_value: averageOrderValue,
    todays_new_orders: todaysNewOrders,
    todays_order_value: todaysOrderValue,
    paid_order_value: paidOrderValue,
    pending_order_value: pendingOrderValue,
    unfulfilled_order_value: unfulfilledOrderValue,
    previous_pending_orders: previousPendingOrders,
    unfulfilled_orders: unfulfilledOrders,
    partially_fulfilled_orders: partiallyFulfilledOrders,
    payment_pending_orders: paymentPendingOrders,
    fulfilled_today: fulfilledToday,
    completed_today_internal: completedTodayInternal,
    overdue_orders: overdueOrders,
    on_hold_orders: onHoldOrders,
    remaining_daily_workload: remainingDailyWorkload,
    daily_completion_pct: dailyCompletionPct,
    staff_performance: staffPerformance,
    aging_buckets: buckets.map(({ bucket, count }) => ({ bucket, count })),
    fulfillment_trends: trends,
    pending_reason_breakdown: pendingReasonBreakdown,
    priority_orders: priorityOrders,
    recent_activity: params.auditLogs.slice(0, 12),
    integration_health: {
      shopify_connected: Boolean(params.shopifyStore?.is_connected),
      shopify_last_sync: params.shopifyStore?.last_sync_at || null,
      shopify_status: params.shopifyStore?.last_health_status || "unconfigured",
      whatsapp_configured: params.whatsappConfigured,
      whatsapp_dry_run: params.whatsappDryRun,
      queue_pending: params.queue.filter((q) => q.status === "queued").length,
      queue_failed: params.queue.filter((q) => q.status === "failed").length,
    },
  };
}
