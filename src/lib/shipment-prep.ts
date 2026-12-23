import type { Order } from "@/lib/types";
import type { OpsOrderState } from "@/lib/ops-store";
import type { OpsProcessingStatus } from "@/lib/ops-workflow";

export type ExceptionType =
  | "missing_phone"
  | "invalid_pincode"
  | "address_issue"
  | "pending_non_cod_payment"
  | "uncertain_cod_amount"
  | "pending_customization"
  | "missing_actual_weight"
  | "overdue"
  | "failed_indiapost_booking"
  | "failed_shopify_fulfillment"
  | "cancelled"
  | "duplicate_shipment_attempt";

export interface ShipmentDraft {
  order_id: string;
  order_number: string;
  recipient_name: string;
  recipient_phone: string | null; // Never invented
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  pincode: string;
  address_valid: boolean;
  phone_valid: boolean;
  pincode_valid: boolean;
  payment_classification:
    | "prepaid_paid"
    | "approved_partial_cod"
    | "pending_online_payment"
    | "cod_pending"
    | "refunded_or_voided"
    | "uncertain";
  cod_eligible: boolean;
  /** Exact collectible COD amount, or NULL when uncertain (NEVER silently defaults to 0!) */
  cod_amount: number | null;
  outstanding_amount: number | null;
  cod_needs_confirmation: boolean;
  has_customization: boolean;
  customization_tags: string[];
  recommended_service: "SP_INLAND_PARCEL" | "BUSINESS_PARCEL";
  recommended_package: string;
  /** Recommended preset weight only — NOT confirmed actual weight */
  recommended_weight_preset_grams: number;
  recommended_dimensions_cm: { length: number; breadth: number; height: number };
  actual_weight_confirmed: boolean;
  missing_fields: string[];
  exceptions: ExceptionType[];
  ready_for_booking: boolean;
}

function normalizePhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return null;
}

function normalizePincode(raw?: string | null): string {
  if (!raw) return "";
  return String(raw).replace(/\D/g, "").slice(0, 6);
}

/**
 * Intelligent Automatic Shipment Preparation.
 * - Normalizes recipient shipping details from authoritative Shopify Order object.
 * - NEVER invents phone numbers or addresses.
 * - NEVER silently defaults uncertain COD amounts to 0.
 * - NEVER marks preset parcel weights as confirmed actual weight.
 */
export function prepareShipmentDraft(
  order: Order,
  ops?: OpsOrderState | null,
  options?: {
    actualWeightConfirmed?: boolean;
    confirmedCodAmount?: number | null;
    now?: Date;
  }
): ShipmentDraft {
  const now = options?.now ?? new Date();
  const addr = order.shipping_address || {};
  const address1 = String(addr.address1 || "").trim();
  const address2 = String(addr.address2 || "").trim();
  const city = String(addr.city || "").trim();
  const state = String(addr.province || "").trim();
  const pincode = normalizePincode(addr.zip);
  const rawPhone = order.customer_phone || null;
  const phone = normalizePhone(rawPhone);

  const addressValid = Boolean(address1.length >= 3 && city.length >= 2 && state.length >= 2);
  const pincodeValid = /^\d{6}$/.test(pincode);
  const phoneValid = Boolean(phone && /^\d{10}$/.test(phone));

  // Detect customization requirements from line items + tags + notes
  const textBlob = [
    ...(order.items || []).map((i) => `${i.product_title} ${i.variant_title || ""} ${i.sku || ""}`),
    ...(Array.isArray((order as unknown as { tags?: string[] }).tags)
      ? (order as unknown as { tags: string[] }).tags
      : []),
    String((order as unknown as { customer_note?: string }).customer_note || ""),
  ].join(" ");

  const customizationTags: string[] = [];
  if (/pre.?pleat|zip\s*&?\s*go/i.test(textBlob)) customizationTags.push("Pre-pleating");
  if (/stitch|blouse\s*stitch|tailor/i.test(textBlob)) customizationTags.push("Stitching");
  if (/gift\s*wrap|gift\s*box/i.test(textBlob)) customizationTags.push("Gift Wrap");
  if (/fall\s*&?\s*pico|fall\s*pico/i.test(textBlob)) customizationTags.push("Fall & Pico");
  const hasCustomization = customizationTags.length > 0;

  // Authoritative payment & COD classification (supports Breeze, Juspay, Seper Money, Carty & native COD)
  const payStatus = String(order.shopify_payment_status || "").toLowerCase();
  const gateways = Array.isArray((order as unknown as { payment_gateway_names?: string[] }).payment_gateway_names)
    ? (order as unknown as { payment_gateway_names: string[] }).payment_gateway_names
    : [];
  const gatewayBlob = gateways.join(" ").toLowerCase();
  const tagsLower = textBlob.toLowerCase();
  const hasBreezePartialCod =
    /\bcod\b|cash on delivery/i.test(gatewayBlob) ||
    /\bbreeze\b|\bpartial\s*cod\b|\bpartially_paid\b|\bjuspay\b|\bseper\b|\bcarty\b/i.test(tagsLower) ||
    Boolean((order as unknown as { breeze_order_id?: string | null }).breeze_order_id);
  const isExplicitCod =
    hasBreezePartialCod ||
    /\bcod\b|cash on delivery|partial cod/i.test(tagsLower) ||
    String(order.shipping_method || "").toLowerCase().includes("cod");

  let paymentClassification: ShipmentDraft["payment_classification"] = "uncertain";
  let codEligible = false;
  let codAmount: number | null = null;
  let outstandingAmount: number | null = null;
  let codNeedsConfirmation = false;

  const totalAmount = Number(order.total_amount || 0);
  const rawPaid = (order as unknown as { paid_amount?: number | null }).paid_amount;
  const rawOutstanding = (order as unknown as { outstanding_amount?: number | null })
    .outstanding_amount;
  const derivedOutstanding =
    typeof rawOutstanding === "number" && Number.isFinite(rawOutstanding)
      ? rawOutstanding
      : typeof rawPaid === "number" && Number.isFinite(rawPaid) && totalAmount > 0
      ? Math.max(0, Number((totalAmount - rawPaid).toFixed(2)))
      : null;

  if (payStatus === "paid") {
    paymentClassification = "prepaid_paid";
    codEligible = false;
    codAmount = 0;
    outstandingAmount = 0;
  } else if (payStatus === "refunded" || payStatus === "voided" || payStatus === "partially_refunded") {
    paymentClassification = "refunded_or_voided";
    codEligible = false;
    codAmount = 0;
    outstandingAmount = 0;
  } else if (payStatus === "partially_paid") {
    if (options?.confirmedCodAmount != null && Number.isFinite(options.confirmedCodAmount)) {
      paymentClassification = "approved_partial_cod";
      codEligible = options.confirmedCodAmount > 0;
      codAmount = options.confirmedCodAmount;
      outstandingAmount = options.confirmedCodAmount;
      codNeedsConfirmation = false;
    } else if (isExplicitCod && typeof derivedOutstanding === "number" && derivedOutstanding > 0) {
      paymentClassification = "approved_partial_cod";
      codEligible = true;
      codAmount = derivedOutstanding;
      outstandingAmount = derivedOutstanding;
      codNeedsConfirmation = false;
    } else if (isExplicitCod) {
      // Partial COD detected, but exact balance missing — NEVER default to 0!
      paymentClassification = "approved_partial_cod";
      codEligible = true;
      codAmount = null;
      outstandingAmount = null;
      codNeedsConfirmation = true;
    } else {
      // Partially paid without explicit COD approval — distinguish from COD!
      paymentClassification = "pending_online_payment";
      codEligible = false;
      codAmount = null;
      outstandingAmount = derivedOutstanding;
      codNeedsConfirmation = true;
    }
  } else if (payStatus === "pending" || payStatus === "authorized") {
    if (isExplicitCod) {
      paymentClassification = "cod_pending";
      codEligible = true;
      codAmount = totalAmount > 0 ? totalAmount : null;
      outstandingAmount = totalAmount > 0 ? totalAmount : null;
      codNeedsConfirmation = totalAmount <= 0;
    } else {
      paymentClassification = "pending_online_payment";
      codEligible = false;
      codAmount = null;
      outstandingAmount = totalAmount > 0 ? totalAmount : null;
      codNeedsConfirmation = true;
    }
  } else {
    paymentClassification = "uncertain";
    codEligible = false;
    codAmount = null;
    outstandingAmount = null;
    codNeedsConfirmation = true;
  }

  // Packaging preset recommendation (NEVER treated as confirmed actual weight!)
  const itemCount = (order.items || []).reduce((sum, i) => sum + Math.max(1, i.quantity || 1), 0) || 1;
  const recommendedWeightPresetGrams = Math.min(5000, Math.max(350, itemCount * 450));
  const recommendedDimensions =
    itemCount >= 4
      ? { length: 36, breadth: 28, height: 10 }
      : itemCount >= 2
      ? { length: 32, breadth: 25, height: 7 }
      : { length: 30, breadth: 24, height: 4 };

  const recommendedService: "SP_INLAND_PARCEL" | "BUSINESS_PARCEL" =
    recommendedWeightPresetGrams > 1500 ? "BUSINESS_PARCEL" : "SP_INLAND_PARCEL";
  const recommendedPackage =
    itemCount >= 4 ? "Large Box" : itemCount >= 2 ? "Medium Box" : "Saree Poly Mailer";

  const actualWeightConfirmed = Boolean(options?.actualWeightConfirmed);

  // Collect missing fields & structured exceptions
  const missingFields: string[] = [];
  const exceptions: ExceptionType[] = [];

  if (!addressValid) {
    if (!address1) missingFields.push("Street Address");
    if (!city) missingFields.push("City");
    if (!state) missingFields.push("State");
    exceptions.push("address_issue");
  }
  if (!pincodeValid) {
    missingFields.push("Valid 6-digit PIN Code");
    exceptions.push("invalid_pincode");
  }
  if (!phoneValid) {
    missingFields.push("Valid 10-digit Mobile Number");
    exceptions.push("missing_phone");
  }
  if (paymentClassification === "pending_online_payment") {
    exceptions.push("pending_non_cod_payment");
  }
  if (codNeedsConfirmation) {
    missingFields.push("Confirmed COD / Outstanding Amount");
    exceptions.push("uncertain_cod_amount");
  }
  if (hasCustomization && !ops?.customization_verified) {
    exceptions.push("pending_customization");
  }
  if (!actualWeightConfirmed) {
    exceptions.push("missing_actual_weight");
  }
  if (order.is_cancelled) {
    exceptions.push("cancelled");
  }
  if (
    order.due_at &&
    new Date(order.due_at).getTime() < now.getTime() &&
    order.shopify_fulfillment_status !== "fulfilled" &&
    !order.is_cancelled
  ) {
    exceptions.push("overdue");
  }
  if (ops?.shopify_fulfill_pending_retry) {
    exceptions.push("failed_shopify_fulfillment");
  }
  if (ops?.processing_status === "delivery_failed") {
    exceptions.push("failed_indiapost_booking");
  }

  const blockingExceptions = new Set<ExceptionType>([
    "address_issue",
    "invalid_pincode",
    "missing_phone",
    "uncertain_cod_amount",
    "cancelled",
    "pending_non_cod_payment",
  ]);
  const readyForBooking =
    actualWeightConfirmed && !exceptions.some((e) => blockingExceptions.has(e));

  return {
    order_id: order.id,
    order_number: order.shopify_order_number,
    recipient_name: order.customer_name || "",
    recipient_phone: phone,
    address_line_1: address1,
    address_line_2: address2,
    city,
    state,
    pincode,
    address_valid: addressValid,
    phone_valid: phoneValid,
    pincode_valid: pincodeValid,
    payment_classification: paymentClassification,
    cod_eligible: codEligible,
    cod_amount: codAmount,
    outstanding_amount: outstandingAmount,
    cod_needs_confirmation: codNeedsConfirmation,
    has_customization: hasCustomization,
    customization_tags: customizationTags,
    recommended_service: recommendedService,
    recommended_package: recommendedPackage,
    recommended_weight_preset_grams: recommendedWeightPresetGrams,
    recommended_dimensions_cm: recommendedDimensions,
    actual_weight_confirmed: actualWeightConfirmed,
    missing_fields: missingFields,
    exceptions,
    ready_for_booking: readyForBooking,
  };
}

export function isEligibleForFastProcessing(status: OpsProcessingStatus): boolean {
  return (
    status === "new_order" ||
    status === "verification" ||
    status === "ready_to_pack" ||
    status === "packing" ||
    status === "packed" ||
    status === "ready_to_dispatch" ||
    status === "indiapost_booked"
  );
}
