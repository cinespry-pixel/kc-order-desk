import { getHoursElapsed, getIstBusinessDate } from "@/lib/timezone";
import type {
  EscalationHistoryItem,
  EscalationRule,
  Order,
  StaffMember,
  UserRole,
} from "@/lib/types";

export interface EscalationCandidate {
  idempotency_key: string;
  rule_id: string;
  rule_label: string;
  order_id: string | null;
  order_number: string | null;
  staff_id: string | null;
  notified_roles: UserRole[];
  summary: string;
}

/**
 * Evaluates escalation rules deterministically while:
 * - Excluding cancelled and fully fulfilled Shopify orders
 * - Enforcing rule cooldown windows and idempotency keys
 * - Respecting exclude_on_hold toggles
 */
export function evaluateEscalationRules(params: {
  orders: Order[];
  staff: StaffMember[];
  rules: EscalationRule[];
  recentHistory: EscalationHistoryItem[];
  now?: Date;
}): EscalationCandidate[] {
  const now = params.now ?? new Date();
  const todayIst = getIstBusinessDate(now);
  const candidates: EscalationCandidate[] = [];

  const activeOpenOrders = params.orders.filter(
    (o) =>
      !o.is_cancelled &&
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  );

  const hasRecentTrigger = (
    ruleId: string,
    orderId: string | null,
    staffId: string | null,
    cooldownHours: number
  ) => {
    const cutoff = now.getTime() - cooldownHours * 3600000;
    return params.recentHistory.some(
      (h) =>
        h.rule_id === ruleId &&
        h.order_id === orderId &&
        h.staff_id === staffId &&
        new Date(h.triggered_at).getTime() >= cutoff
    );
  };

  for (const rule of params.rules) {
    if (!rule.is_enabled) continue;

    if (
      rule.trigger_type === "pending_24h" ||
      rule.trigger_type === "pending_48h" ||
      rule.trigger_type === "pending_72h"
    ) {
      for (const order of activeOpenOrders) {
        if (rule.exclude_on_hold && order.internal_status === "on_hold") continue;
        const hrs = getHoursElapsed(order.shopify_created_at, now);
        if (hrs < rule.threshold_hours) continue;

        // Avoid double-triggering 24h when 48h/72h applies only if needed — keep distinct per rule
        if (hasRecentTrigger(rule.id, order.id, order.assigned_staff_id, rule.cooldown_hours)) {
          continue;
        }

        const bucketSlot = Math.floor(now.getTime() / (Math.max(1, rule.cooldown_hours) * 3600000));
        candidates.push({
          idempotency_key: `${rule.rule_key}:${order.id}:${bucketSlot}`,
          rule_id: rule.id,
          rule_label: rule.label,
          order_id: order.id,
          order_number: order.shopify_order_number,
          staff_id: order.assigned_staff_id,
          notified_roles: rule.notify_roles,
          summary: `${rule.label}: Order ${order.shopify_order_number} pending ${Math.floor(hrs)}h`,
        });
      }
    } else if (rule.trigger_type === "stale_staff_update") {
      for (const order of activeOpenOrders) {
        if (!order.assigned_staff_id) continue;
        if (rule.exclude_on_hold && order.internal_status === "on_hold") continue;
        const staleHrs = getHoursElapsed(order.last_status_updated_at, now);
        if (staleHrs < rule.threshold_hours) continue;
        if (hasRecentTrigger(rule.id, order.id, order.assigned_staff_id, rule.cooldown_hours)) {
          continue;
        }
        const bucketSlot = Math.floor(now.getTime() / (Math.max(1, rule.cooldown_hours) * 3600000));
        candidates.push({
          idempotency_key: `${rule.rule_key}:${order.id}:${bucketSlot}`,
          rule_id: rule.id,
          rule_label: rule.label,
          order_id: order.id,
          order_number: order.shopify_order_number,
          staff_id: order.assigned_staff_id,
          notified_roles: rule.notify_roles,
          summary: `No status update for ${Math.floor(staleHrs)}h on ${order.shopify_order_number}`,
        });
      }
    } else if (rule.trigger_type === "target_missed") {
      for (const sm of params.staff) {
        const completedToday = params.orders.filter(
          (o) =>
            !o.is_cancelled &&
            o.assigned_staff_id === sm.id &&
            o.internal_status === "completed" &&
            o.completed_at &&
            getIstBusinessDate(o.completed_at) === todayIst
        ).length;
        const openAssigned = activeOpenOrders.filter(
          (o) => o.assigned_staff_id === sm.id
        ).length;
        if (openAssigned > 0 && completedToday < sm.daily_target) {
          if (hasRecentTrigger(rule.id, null, sm.id, rule.cooldown_hours)) continue;
          candidates.push({
            idempotency_key: `${rule.rule_key}:${sm.id}:${todayIst}`,
            rule_id: rule.id,
            rule_label: rule.label,
            order_id: null,
            order_number: null,
            staff_id: sm.id,
            notified_roles: rule.notify_roles,
            summary: `${sm.profile?.full_name || sm.staff_code} completed ${completedToday}/${sm.daily_target} target with ${openAssigned} remaining`,
          });
        }
      }
    } else if (rule.trigger_type === "daily_completed") {
      if (activeOpenOrders.length === 0 && params.orders.length > 0) {
        if (!hasRecentTrigger(rule.id, null, null, rule.cooldown_hours)) {
          candidates.push({
            idempotency_key: `${rule.rule_key}:${todayIst}`,
            rule_id: rule.id,
            rule_label: rule.label,
            order_id: null,
            order_number: null,
            staff_id: null,
            notified_roles: rule.notify_roles,
            summary: `All daily orders completed for ${todayIst}`,
          });
        }
      }
    }
  }

  return candidates;
}
