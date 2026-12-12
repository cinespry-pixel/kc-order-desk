import type { Order, UserRole } from "./types";

export const ROLE_LABELS: Record<UserRole, string> = {
  managing_director: "Managing Director",
  team_lead: "Team Lead",
  ecommerce_manager: "Ecommerce Manager",
  staff: "Order Processing",
  creative_staff: "Creative Team",
};

export function canViewAllOrders(role: UserRole): boolean {
  return (
    role === "managing_director" ||
    role === "team_lead" ||
    role === "ecommerce_manager" ||
    role === "staff"
  );
}

export function canMutateOrderStatus(role: UserRole): boolean {
  return role === "team_lead" || role === "ecommerce_manager" || role === "staff";
}

export function canAssignOrders(role: UserRole): boolean {
  return role === "team_lead" || role === "ecommerce_manager";
}

export function canManageTeam(role: UserRole): boolean {
  return role === "team_lead" || role === "ecommerce_manager";
}

export function canManageIntegrations(role: UserRole): boolean {
  return role === "team_lead";
}

export function canManageSettings(role: UserRole): boolean {
  return role === "team_lead";
}

export function canViewReports(role: UserRole): boolean {
  return (
    role === "managing_director" ||
    role === "team_lead" ||
    role === "ecommerce_manager"
  );
}

export function canFulfillShopifyOrder(role: UserRole): boolean {
  return role === "team_lead" || role === "ecommerce_manager";
}

export function canSendManualReports(role: UserRole): boolean {
  return role === "team_lead" || role === "ecommerce_manager";
}

export function canManageTasks(role: UserRole): boolean {
  return (
    role === "team_lead" ||
    role === "ecommerce_manager" ||
    role === "managing_director"
  );
}

export function canViewCustomerContactDetails(role: UserRole): boolean {
  return role !== "creative_staff";
}

export function sanitizeOrderForRole(order: Order): Order {
  return order;
}
