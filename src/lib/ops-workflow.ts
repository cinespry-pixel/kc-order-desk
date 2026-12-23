/**
 * Canonical Smart Order Processing Workflow for K. Chinnadurai & Co.
 * Kept strictly separate from Shopify payment_status and fulfillment_status.
 */

export type OpsProcessingStatus =
  // Main operational flow
  | "new_order"
  | "verification"
  | "ready_to_pack"
  | "packing"
  | "packed"
  | "ready_to_dispatch"
  | "indiapost_booked"
  | "dispatched"
  | "in_transit"
  | "delivered"
  // Exception & terminal statuses
  | "on_hold"
  | "payment_pending"
  | "address_issue"
  | "customer_confirmation_required"
  | "cancelled"
  | "returned"
  | "delivery_failed";

export type OpsPlatformSource = "kc_workspace" | "shopify_admin" | "system";

export interface WorkflowMeta {
  id: OpsProcessingStatus;
  label: string;
  shortLabel: string;
  description: string;
  group: "active" | "shipping" | "exception" | "terminal";
  stepIndex?: number; // 0..9 for main pipeline
  badgeLight: string;
  badgeDark: string;
  dotColor: string;
}

export const WORKFLOW_STAGES: WorkflowMeta[] = [
  {
    id: "new_order",
    label: "New Order",
    shortLabel: "New",
    description: "Synced from Shopify, awaiting verification",
    group: "active",
    stepIndex: 0,
    badgeLight: "bg-sky-50 text-sky-700 border-sky-200",
    badgeDark: "dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    dotColor: "bg-sky-500",
  },
  {
    id: "verification",
    label: "Verification",
    shortLabel: "Verifying",
    description: "Address, payment & customization verification in progress",
    group: "active",
    stepIndex: 1,
    badgeLight: "bg-indigo-50 text-indigo-700 border-indigo-200",
    badgeDark: "dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    dotColor: "bg-indigo-500",
  },
  {
    id: "ready_to_pack",
    label: "Ready to Pack",
    shortLabel: "To Pack",
    description: "Verified and cleared for packing team",
    group: "active",
    stepIndex: 2,
    badgeLight: "bg-violet-50 text-violet-700 border-violet-200",
    badgeDark: "dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
    dotColor: "bg-violet-500",
  },
  {
    id: "packing",
    label: "Packing",
    shortLabel: "Packing",
    description: "Products being checked and packed",
    group: "active",
    stepIndex: 3,
    badgeLight: "bg-amber-50 text-amber-800 border-amber-200",
    badgeDark: "dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    dotColor: "bg-amber-500",
  },
  {
    id: "packed",
    label: "Packed",
    shortLabel: "Packed",
    description: "All items verified and parcel sealed",
    group: "active",
    stepIndex: 4,
    badgeLight: "bg-lime-50 text-lime-800 border-lime-200",
    badgeDark: "dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-800",
    dotColor: "bg-lime-500",
  },
  {
    id: "ready_to_dispatch",
    label: "Ready to Dispatch",
    shortLabel: "To Dispatch",
    description: "Ready for India Post booking and label printing",
    group: "shipping",
    stepIndex: 5,
    badgeLight: "bg-pink-50 text-[#F80088] border-pink-200",
    badgeDark: "dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800",
    dotColor: "bg-[#F80088]",
  },
  {
    id: "indiapost_booked",
    label: "India Post Booked",
    shortLabel: "Booked",
    description: "Barcode generated and consignment booked with India Post",
    group: "shipping",
    stepIndex: 6,
    badgeLight: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    badgeDark: "dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800",
    dotColor: "bg-fuchsia-500",
  },
  {
    id: "dispatched",
    label: "Dispatched",
    shortLabel: "Dispatched",
    description: "Handed over to India Post and Shopify fulfillment updated",
    group: "shipping",
    stepIndex: 7,
    badgeLight: "bg-cyan-50 text-cyan-800 border-cyan-200",
    badgeDark: "dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800",
    dotColor: "bg-cyan-500",
  },
  {
    id: "in_transit",
    label: "In Transit",
    shortLabel: "In Transit",
    description: "Moving through India Post network",
    group: "shipping",
    stepIndex: 8,
    badgeLight: "bg-blue-50 text-blue-700 border-blue-200",
    badgeDark: "dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    dotColor: "bg-blue-500",
  },
  {
    id: "delivered",
    label: "Delivered",
    shortLabel: "Delivered",
    description: "Delivered to customer",
    group: "terminal",
    stepIndex: 9,
    badgeLight: "bg-emerald-50 text-emerald-700 border-emerald-200",
    badgeDark: "dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    dotColor: "bg-emerald-500",
  },
  // Exception statuses
  {
    id: "on_hold",
    label: "On Hold",
    shortLabel: "On Hold",
    description: "Temporarily paused pending staff review",
    group: "exception",
    badgeLight: "bg-slate-100 text-slate-700 border-slate-300",
    badgeDark: "dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotColor: "bg-slate-500",
  },
  {
    id: "payment_pending",
    label: "Payment Pending",
    shortLabel: "Unpaid",
    description: "Awaiting payment or COD confirmation",
    group: "exception",
    badgeLight: "bg-orange-50 text-orange-800 border-orange-200",
    badgeDark: "dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    dotColor: "bg-orange-500",
  },
  {
    id: "address_issue",
    label: "Address Issue",
    shortLabel: "Address Issue",
    description: "Missing or invalid shipping address / PIN code",
    group: "exception",
    badgeLight: "bg-rose-50 text-rose-700 border-rose-200",
    badgeDark: "dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    dotColor: "bg-rose-500",
  },
  {
    id: "customer_confirmation_required",
    label: "Customer Confirmation Required",
    shortLabel: "Needs Confirm",
    description: "Waiting on customer confirmation or customization details",
    group: "exception",
    badgeLight: "bg-yellow-50 text-yellow-800 border-yellow-200",
    badgeDark: "dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800",
    dotColor: "bg-yellow-500",
  },
  {
    id: "cancelled",
    label: "Cancelled",
    shortLabel: "Cancelled",
    description: "Order cancelled",
    group: "terminal",
    badgeLight: "bg-zinc-100 text-zinc-600 border-zinc-300",
    badgeDark: "dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700",
    dotColor: "bg-zinc-500",
  },
  {
    id: "returned",
    label: "Returned",
    shortLabel: "Returned",
    description: "RTO / returned back to store",
    group: "terminal",
    badgeLight: "bg-red-50 text-red-700 border-red-200",
    badgeDark: "dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
    dotColor: "bg-red-500",
  },
  {
    id: "delivery_failed",
    label: "Delivery Failed",
    shortLabel: "Failed",
    description: "India Post delivery attempt failed",
    group: "exception",
    badgeLight: "bg-rose-50 text-rose-800 border-rose-300",
    badgeDark: "dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    dotColor: "bg-rose-600",
  },
];

export const WORKFLOW_MAP: Record<OpsProcessingStatus, WorkflowMeta> =
  Object.fromEntries(WORKFLOW_STAGES.map((s) => [s.id, s])) as Record<
    OpsProcessingStatus,
    WorkflowMeta
  >;

export const MAIN_PIPELINE_ORDER: OpsProcessingStatus[] = [
  "new_order",
  "verification",
  "ready_to_pack",
  "packing",
  "packed",
  "ready_to_dispatch",
  "indiapost_booked",
  "dispatched",
  "in_transit",
  "delivered",
];

export const EXCEPTION_STATUSES: OpsProcessingStatus[] = [
  "on_hold",
  "payment_pending",
  "address_issue",
  "customer_confirmation_required",
  "delivery_failed",
  "returned",
  "cancelled",
];

export function isValidOpsStatus(value: string): value is OpsProcessingStatus {
  return value in WORKFLOW_MAP;
}

export function getNextStage(current: OpsProcessingStatus): OpsProcessingStatus | null {
  const idx = MAIN_PIPELINE_ORDER.indexOf(current);
  if (idx >= 0 && idx < MAIN_PIPELINE_ORDER.length - 1) {
    return MAIN_PIPELINE_ORDER[idx + 1];
  }
  return null;
}

export function mapLegacyStatusToOps(
  legacy?: string | null,
  shopifyFulfillment?: string | null,
  shopifyPayment?: string | null
): OpsProcessingStatus {
  const ful = (shopifyFulfillment || "").toLowerCase();
  const pay = (shopifyPayment || "").toLowerCase();
  if (ful === "fulfilled") return "dispatched";
  if (legacy === "on_hold") return "on_hold";
  if (legacy === "ready_to_dispatch") return "ready_to_dispatch";
  if (legacy === "packing") return "packing";
  if (legacy === "processing") return "verification";
  if (legacy === "completed") return "dispatched";
  if (pay === "pending") return "payment_pending";
  return "new_order";
}

export function formatIstTimestamp(iso: string | Date = new Date()): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatIstTimeOnly(iso: string | Date = new Date()): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function getIstDateKey(iso: string | Date = new Date()): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // YYYY-MM-DD
}

export interface OrderSafetyWarning {
  code:
    | "missing_address"
    | "invalid_pincode"
    | "missing_phone"
    | "payment_pending"
    | "cod_order"
    | "customization_unchecked"
    | "overdue"
    | "shopify_fulfill_retry";
  severity: "warning" | "error" | "info";
  message: string;
}

export function computeOrderSafetyWarnings(input: {
  address1?: string | null;
  city?: string | null;
  province?: string | null;
  zip?: string | null;
  phone?: string | null;
  paymentStatus?: string | null;
  fulfillmentStatus?: string | null;
  dueAt?: string | null;
  hasCustomization?: boolean;
  customizationVerified?: boolean;
  shopifyFulfillPendingRetry?: boolean;
}): OrderSafetyWarning[] {
  const warnings: OrderSafetyWarning[] = [];
  if (!input.address1 || !input.city || !input.province) {
    warnings.push({
      code: "missing_address",
      severity: "error",
      message: "Incomplete shipping address (street, city, or state missing).",
    });
  }
  const pin = String(input.zip || "").replace(/\D/g, "");
  if (pin.length !== 6) {
    warnings.push({
      code: "invalid_pincode",
      severity: "error",
      message: `Invalid or missing 6-digit PIN code (${input.zip || "empty"}).`,
    });
  }
  const ph = String(input.phone || "").replace(/\D/g, "");
  if (ph.length < 10) {
    warnings.push({
      code: "missing_phone",
      severity: "warning",
      message: "Customer phone number is missing or shorter than 10 digits.",
    });
  }
  const pay = (input.paymentStatus || "").toLowerCase();
  if (pay === "pending") {
    warnings.push({
      code: "payment_pending",
      severity: "warning",
      message: "Payment is still pending — verify before dispatching.",
    });
  } else if (pay === "partially_paid") {
    warnings.push({
      code: "cod_order",
      severity: "info",
      message: "Partial payment / COD balance pending.",
    });
  }
  if (input.hasCustomization && !input.customizationVerified) {
    warnings.push({
      code: "customization_unchecked",
      severity: "warning",
      message: "Verify pre-pleating / stitching / gift wrap customization before packing.",
    });
  }
  if (
    input.dueAt &&
    new Date(input.dueAt).getTime() < Date.now() &&
    (input.fulfillmentStatus || "").toLowerCase() !== "fulfilled"
  ) {
    warnings.push({
      code: "overdue",
      severity: "error",
      message: "Order is past its dispatch SLA due date.",
    });
  }
  if (input.shopifyFulfillPendingRetry) {
    warnings.push({
      code: "shopify_fulfill_retry",
      severity: "error",
      message:
        "India Post booking succeeded, but Shopify fulfillment failed. Retry Shopify only — do NOT re-book.",
    });
  }
  return warnings;
}
