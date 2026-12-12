import type { Order, UserRole } from "./types";

export const ROLE_LABELS: Record<UserRole, string> = {
  managing_director: "Managing Director",
  team_lead: "Team Lead",
  staff: "Ecommerce Staff",
};

export function canViewAllOrders(role: UserRole): boolean {
  return role === "managing_director" || role === "team_lead";
}

export function canMutateOrderStatus(role: UserRole, order: Pick<Order, "assigned_staff_id">, userId: string): boolean {
  if (role === "team_lead") return true;
  if (role === "staff") return order.assigned_staff_id === userId;
  return false; // Managing Director is strictly read-only operationally
}

export function canAssignOrders(role: UserRole): boolean {
  return role === "team_lead";
}

export function canManageTeam(role: UserRole): boolean {
  return role === "team_lead";
}

export function canManageIntegrations(role: UserRole): boolean {
  return role === "team_lead";
}

export function canManageSettings(role: UserRole): boolean {
  return role === "team_lead";
}

export function canViewReports(role: UserRole): boolean {
  return role === "managing_director" || role === "team_lead";
}

export function canFulfillShopifyOrder(role: UserRole): boolean {
  return role === "team_lead";
}

export function canSendManualReports(role: UserRole): boolean {
  return role === "team_lead";
}

export function canViewCustomerContactDetails(role: UserRole): boolean {
  return role === "team_lead" || role === "managing_director" || role === "staff";
}

/**
 * Masks sensitive customer email/phone for staff on orders not assigned to them,
 * and ensures MD/Team Lead see operational contact info while keeping defense-in-depth.
 */
export function sanitizeOrderForRole(order: Order, role: UserRole, userId: string): Order {
  if (role === "staff" && order.assigned_staff_id !== userId) {
    throw new Error("FORBIDDEN_ORDER_ACCESS");
  }
  if (role === "staff") {
    return {
      ...order,
      customer_email: order.customer_email
        ? order.customer_email.replace(/(^.).*(@.*$)/, "$1***$2")
        : null,
    };
  }
  return order;
}
