import type { Order, UserRole } from "./types";

export const ROLE_LABELS: Record<UserRole, string> = {
  managing_director: "Managing Director",
  team_lead: "Team Lead",
  staff: "Ecommerce Staff",
};

export function canViewAllOrders(role: UserRole): boolean {
  return role === "managing_director" || role === "team_lead" || role === "staff";
}

export function canMutateOrderStatus(role: UserRole): boolean {
  if (role === "team_lead" || role === "staff") return true;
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

export function sanitizeOrderForRole(order: Order): Order {
  return order;
}
