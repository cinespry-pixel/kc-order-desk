/**
 * India Post Developer Portal (Customer Integrations v1.0.1) Server-Side Client
 *
 * Official sandbox base URL: https://test.cept.gov.in/beextcustomer
 * Docs: https://app.indiapost.gov.in/developer-portal/api-docs
 *
 * Auth: OAuth 2.0 / OIDC-style JWT Bearer token via:
 *   - POST /v1/access/login
 *   - POST /v1/access/TokenWithRtoken
 */

export const INDIAPOST_SANDBOX_BASE_URL = "https://test.cept.gov.in/beextcustomer";
export const INDIAPOST_PRODUCTION_BASE_URL = "https://app.indiapost.gov.in/beextcustomer";
export const INDIAPOST_TRACKING_WEB_URL =
  "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx";

export type IndiaPostEnvironment = "sandbox" | "production";

export interface IndiaPostSenderDefaults {
  sender_name: string;
  sender_mobile_no: string;
  sender_add_line_1: string;
  sender_add_line_2: string;
  sender_city: string;
  sender_state: string;
  sender_pincode: string;
  source_office_id: string;
  drop_off_pincode: string;
  pickup_or_dropoff: "DROPOFF" | "PICKUP";
}

export interface IndiaPostConfig {
  environment: IndiaPostEnvironment;
  base_url: string;
  username: string;
  password: string;
  custom_id: string;
  contract_id: string;
  default_article_type: string;
  default_weight_grams: number;
  default_length_cm: number;
  default_breadth_cm: number;
  default_height_cm: number;
  sender: IndiaPostSenderDefaults;
}

export interface IndiaPostTokenSet {
  access_token: string;
  refresh_token: string;
  id_token?: string;
  expires_at: number; // epoch ms
  refresh_expires_at: number; // epoch ms
  token_type?: string;
  scope?: string;
}

export interface IndiaPostPincodeOffice {
  office_id?: string | number;
  office_name?: string;
  office_type?: string;
  pincode?: string | number;
  city?: string;
  district?: string;
  state?: string;
  division?: string;
  circle?: string;
  delivery?: string;
  [key: string]: unknown;
}

export interface IndiaPostTariffResult {
  success: boolean;
  product_code?: string;
  article_type?: string;
  currency?: string;
  weight?: number;
  chargeable_weight?: number;
  base_tariff?: number;
  cod_charges?: number;
  vas_charges?: number | Record<string, unknown>;
  cgst?: number;
  sgst?: number;
  total_tax?: number;
  final_amount?: number;
  distance_km?: number;
  is_local?: boolean;
  delivery_type?: string;
  [key: string]: unknown;
}

export interface IndiaPostDomesticArticleInput {
  article_type?: string;
  physical_weight: number;
  length?: string | number;
  breadth_diameter?: string | number;
  height?: string | number;
  receiver_name: string;
  receiver_mobile_no: string;
  receiver_add_line_1: string;
  receiver_add_line_2?: string;
  receiver_city: string;
  receiver_state: string;
  receiver_pincode: string;
  destination_office_id?: string;
  codr_cod?: "" | "COD" | "CODR";
  value_for_codr_cod?: number;
  value_of_insurance?: string | number;
  ack?: "TRUE" | "FALSE";
  otp?: "TRUE" | "FALSE";
  pickup_or_dropoff?: "DROPOFF" | "PICKUP";
  sender_override?: Partial<IndiaPostSenderDefaults>;
}

export interface IndiaPostUnifiedBookingResponse {
  success: boolean;
  barcode_no?: string;
  custom_id?: string;
  timestamp?: string;
  booking?: {
    batch_id?: string;
    correlation_id?: string;
    success?: boolean;
    processed?: number;
    total?: number;
    summary?: {
      error_count?: number;
      success_count?: number;
      total_tariff_amount?: number;
    };
    valid_articles?: Array<{
      barcode_no?: string;
      calculated_tariff?: number;
      currency?: string;
      timestamp?: string;
      [key: string]: unknown;
    }>;
    error_articles?: unknown[];
    [key: string]: unknown;
  };
  label?: {
    success?: boolean;
    content_type?: string;
    file_name?: string;
    data?: string; // base64 PDF
  } | null;
  message?: string;
  stage?: string;
  errors?: unknown[];
}

export interface IndiaPostDomesticLabelPayload {
  barcode_no: string;
  service_type: string;
  booking_type?: string;
  channel_type?: string;
  user_type?: string;
  identifier?: string;
  article_length: string;
  article_breadth: string;
  article_height: string;
  physical_weight?: number;
  volumetric_weight?: number;
  recipient_name: string;
  recipient_mobile?: string;
  recipient_addressl1: string;
  recipient_addressl2: string;
  recipient_addressl3?: string;
  recipient_city?: string;
  recipient_state?: string;
  recipient_pin?: string;
  sender_name?: string;
  sender_mobile?: string;
  sender_addressl1?: string;
  sender_addressl2?: string;
  sender_addressl3?: string;
  sender_city?: string;
  sender_state?: string;
  sender_pin?: string;
  booking_office_name?: string;
  booking_office_pin?: string;
  delivery_office_name?: string;
  customer_id?: number;
  user_id?: number;
  size?: string;
  total_amount?: number;
  payment_mode?: string;
  prepaid_flag?: boolean;
  insurance_flag?: boolean;
  insurance_value?: number;
  vpcod_type?: string;
  vpcod_value?: number;
}

export interface IndiaPostBalanceResponse {
  success: boolean;
  message?: string;
  data?: Record<string, unknown>;
}

export interface IndiaPostTrackingResponse {
  success: boolean;
  data?: Record<string, unknown> | Array<Record<string, unknown>>;
  message?: string;
  status_code?: number;
}

export class IndiaPostApiError extends Error {
  status: number;
  errorCode?: string;
  stage?: string;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    options?: { errorCode?: string; stage?: string; details?: unknown }
  ) {
    super(message);
    this.name = "IndiaPostApiError";
    this.status = status;
    this.errorCode = options?.errorCode;
    this.stage = options?.stage;
    this.details = options?.details;
  }
}

export function normalizeBaseUrl(raw?: string): string {
  const clean = (raw || INDIAPOST_SANDBOX_BASE_URL).trim().replace(/\/+$/, "");
  return clean || INDIAPOST_SANDBOX_BASE_URL;
}

// In-memory token cache keyed by base_url + username
const tokenCache = new Map<string, IndiaPostTokenSet>();

function cacheKey(config: Pick<IndiaPostConfig, "base_url" | "username">): string {
  return `${normalizeBaseUrl(config.base_url)}::${config.username.trim()}`;
}

export function clearIndiaPostTokenCache(config?: Pick<IndiaPostConfig, "base_url" | "username">) {
  if (!config) {
    tokenCache.clear();
    return;
  }
  tokenCache.delete(cacheKey(config));
}

function buildTokenSet(data: Record<string, unknown>): IndiaPostTokenSet {
  const accessToken = String(data.access_token || "");
  const refreshToken = String(data.refresh_token || "");
  const expiresInSec = Number(data.expires_in || 900);
  const refreshExpiresInSec = Number(data.refresh_expires_in || 1800);
  const now = Date.now();
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    id_token: typeof data.id_token === "string" ? data.id_token : undefined,
    expires_at: now + Math.max(60, expiresInSec - 30) * 1000,
    refresh_expires_at: now + Math.max(60, refreshExpiresInSec - 30) * 1000,
    token_type: typeof data.token_type === "string" ? data.token_type : "Bearer",
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function loginIndiaPost(
  config: Pick<IndiaPostConfig, "base_url" | "username" | "password">
): Promise<IndiaPostTokenSet> {
  if (!config.username || !config.password) {
    throw new IndiaPostApiError(
      "India Post username and password are required to authenticate.",
      400
    );
  }

  const url = `${normalizeBaseUrl(config.base_url)}/v1/access/login`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: config.username.trim(),
      password: config.password,
    }),
    cache: "no-store",
  });

  const payload = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    errorCode?: string;
    error?: { message?: string; details?: Array<{ msg?: string; path?: string }> };
    data?: Record<string, unknown>;
  };

  if (!res.ok || !payload.success || !payload.data?.access_token) {
    const detailMsg = Array.isArray(payload.error?.details)
      ? payload.error!.details.map((d) => d.msg).filter(Boolean).join("; ")
      : "";
    const msg =
      detailMsg ||
      payload.error?.message ||
      payload.message ||
      `India Post login failed (HTTP ${res.status})`;
    throw new IndiaPostApiError(msg, res.status || 401, {
      errorCode: payload.errorCode,
      details: payload,
    });
  }

  const tokens = buildTokenSet(payload.data);
  tokenCache.set(cacheKey(config), tokens);
  return tokens;
}

export async function refreshIndiaPostToken(
  config: Pick<IndiaPostConfig, "base_url" | "username">,
  refreshToken: string
): Promise<IndiaPostTokenSet> {
  const url = `${normalizeBaseUrl(config.base_url)}/v1/access/TokenWithRtoken`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${refreshToken}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  const payload = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    errorCode?: string;
    data?: Record<string, unknown>;
  };

  if (!res.ok || !payload.data?.access_token) {
    throw new IndiaPostApiError(
      payload.message || `India Post token refresh failed (HTTP ${res.status})`,
      res.status || 401,
      { errorCode: payload.errorCode, details: payload }
    );
  }

  const tokens = buildTokenSet(payload.data);
  tokenCache.set(cacheKey(config), tokens);
  return tokens;
}

export async function getValidIndiaPostAccessToken(
  config: Pick<IndiaPostConfig, "base_url" | "username" | "password">
): Promise<string> {
  const key = cacheKey(config);
  const cached = tokenCache.get(key);
  const now = Date.now();

  if (cached && cached.access_token && cached.expires_at > now) {
    return cached.access_token;
  }

  if (cached && cached.refresh_token && cached.refresh_expires_at > now) {
    try {
      const refreshed = await refreshIndiaPostToken(config, cached.refresh_token);
      return refreshed.access_token;
    } catch {
      // Fall through to fresh login
    }
  }

  const loggedIn = await loginIndiaPost(config);
  return loggedIn.access_token;
}

async function indiaPostFetch<T>(
  config: IndiaPostConfig,
  path: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const token = await getValidIndiaPostAccessToken(config);
  const url = `${normalizeBaseUrl(config.base_url)}${path}`;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (err) {
    if (retryOn401) {
      // Transient ECONNRESET/TLS reset on India Post sandbox gateway — retry once
      await new Promise((r) => setTimeout(r, 350));
      return indiaPostFetch<T>(config, path, init, false);
    }
    const causeCode = (err as { cause?: { code?: string } })?.cause?.code;
    throw new IndiaPostApiError(
      `Connection to India Post failed${causeCode ? ` (${causeCode})` : ""}: ${
        err instanceof Error ? err.message : "Network error"
      }`,
      502
    );
  }

  if (res.status === 401 && retryOn401) {
    clearIndiaPostTokenCache(config);
    return indiaPostFetch<T>(config, path, init, false);
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    throw new IndiaPostApiError(
      String(json.message || `India Post API error (HTTP ${res.status})`),
      res.status,
      {
        errorCode: typeof json.errorCode === "string" ? json.errorCode : undefined,
        stage: typeof json.stage === "string" ? json.stage : undefined,
        details: json,
      }
    );
  }

  return json as T;
}

/** GET /v1/pincode-search (with automatic fallback to official postalpincode.in directory) */
export async function searchIndiaPostPincode(
  config: IndiaPostConfig,
  pincode: string,
  options?: { limit?: number; officeType?: string }
): Promise<{
  success: boolean;
  data: IndiaPostPincodeOffice[];
  returned_records_count?: number;
  message?: string;
  source?: "indiapost_api" | "postalpincode_fallback";
}> {
  const cleanPin = pincode.replace(/\D/g, "").slice(0, 6);
  if (cleanPin.length !== 6) {
    throw new IndiaPostApiError("PIN code must be exactly 6 digits.", 400);
  }
  const qs = new URLSearchParams({ pincode: cleanPin });
  if (options?.limit) qs.set("limit", String(options.limit));
  if (options?.officeType) qs.set("office-type", options.officeType);

  try {
    const res = await indiaPostFetch<{
      success: boolean;
      data: IndiaPostPincodeOffice[];
      returned_records_count?: number;
      message?: string;
    }>(config, `/v1/pincode-search?${qs.toString()}`, {
      method: "GET",
    });
    if (Array.isArray(res.data) && res.data.length > 0) {
      return { ...res, source: "indiapost_api" };
    }
  } catch {
    // Fall back to public India Post PIN directory below
  }

  const fbRes = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
    cache: "no-store",
  });
  const fbJson = (await fbRes.json().catch(() => [])) as Array<{
    Status?: string;
    Message?: string;
    PostOffice?: Array<{
      Name?: string;
      BranchType?: string;
      DeliveryStatus?: string;
      Circle?: string;
      District?: string;
      Division?: string;
      Region?: string;
      State?: string;
      Pincode?: string;
    }>;
  }>;
  const first = fbJson[0];
  if (!first || first.Status !== "Success" || !Array.isArray(first.PostOffice)) {
    throw new IndiaPostApiError(
      first?.Message || `No Post Office found for PIN ${cleanPin}.`,
      404
    );
  }

  const mapped: IndiaPostPincodeOffice[] = first.PostOffice.map((po) => ({
    office_name: po.Name,
    office_type: po.BranchType,
    delivery: po.DeliveryStatus,
    circle: po.Circle,
    district: po.District,
    city: po.District,
    division: po.Division,
    state: po.State,
    pincode: po.Pincode || cleanPin,
  }));

  return {
    success: true,
    data: mapped,
    returned_records_count: mapped.length,
    message: `${first.Message} (via public India Post PIN directory)`,
    source: "postalpincode_fallback",
  };
}

/** GET /v1/speed-post/tariffs */
export async function calculateSpeedPostTariff(
  config: IndiaPostConfig,
  params: {
    productCode?: string;
    weight: number;
    sourcePincode: string;
    destinationPincode: string;
    length?: number;
    width?: number;
    height?: number;
    ins?: number;
    pod?: "YES" | "NO";
    reg?: "YES" | "NO";
    otp?: "YES" | "NO";
  }
): Promise<IndiaPostTariffResult> {
  const qs = new URLSearchParams({
    "product-code": params.productCode || "SP",
    weight: String(params.weight),
    "source-pincode": params.sourcePincode,
    "destination-pincode": params.destinationPincode,
  });
  if (params.length != null) qs.set("length", String(params.length));
  if (params.width != null) qs.set("width", String(params.width));
  if (params.height != null) qs.set("height", String(params.height));
  if (params.ins != null && params.ins > 0) qs.set("INS", String(params.ins));
  if (params.pod) qs.set("POD", params.pod);
  if (params.reg) qs.set("REG", params.reg);
  if (params.otp) qs.set("OTP", params.otp);

  return indiaPostFetch(config, `/v1/speed-post/tariffs?${qs.toString()}`, {
    method: "GET",
  });
}

/** GET /v1/business-parcel-tariff/calculate */
export async function calculateBusinessParcelTariff(
  config: IndiaPostConfig,
  params: {
    productCode?: string;
    weight: number;
    sourcePincode: string;
    destinationPincode: string;
    length?: number;
    width?: number;
    height?: number;
    ins?: number;
    cod?: boolean;
    codAmount?: number;
  }
): Promise<IndiaPostTariffResult> {
  const qs = new URLSearchParams({
    "product-code": params.productCode || "BP",
    weight: String(params.weight),
    "source-pincode": params.sourcePincode,
    "destination-pincode": params.destinationPincode,
  });
  if (params.length != null) qs.set("length", String(params.length));
  if (params.width != null) qs.set("width", String(params.width));
  if (params.height != null) qs.set("height", String(params.height));
  if (params.ins != null && params.ins > 0) qs.set("ins", String(params.ins));
  if (params.cod) {
    qs.set("cod", "true");
    if (params.codAmount != null) qs.set("cod-amount", String(params.codAmount));
  }

  return indiaPostFetch(
    config,
    `/v1/business-parcel-tariff/calculate?${qs.toString()}`,
    { method: "GET" }
  );
}

/**
 * POST /v1/booking/unified/{customId}
 * Books ONE domestic article, auto-generates barcode_no, and returns Base64 PDF label.
 * Note: Per India Post docs, do NOT pass barcode_no in the request body.
 */
export async function bookUnifiedDomesticArticle(
  config: IndiaPostConfig,
  input: IndiaPostDomesticArticleInput
): Promise<IndiaPostUnifiedBookingResponse> {
  if (!config.custom_id) {
    throw new IndiaPostApiError(
      "India Post Customer ID (custom_id) is required for unified booking.",
      400
    );
  }
  const sender = { ...config.sender, ...(input.sender_override || {}) };
  const article = {
    ack: input.ack || "FALSE",
    article_type: input.article_type || config.default_article_type || "SP_INLAND_PARCEL",
    breadth_diameter: String(input.breadth_diameter ?? config.default_breadth_cm ?? 25),
    bulk_customer_id: config.custom_id,
    codr_cod: input.codr_cod || "",
    contract_id: config.contract_id || "",
    destination_office_id: input.destination_office_id || "",
    drop_off_pincode: sender.drop_off_pincode || sender.sender_pincode,
    height: String(input.height ?? config.default_height_cm ?? 5),
    length: String(input.length ?? config.default_length_cm ?? 30),
    otp: input.otp || "FALSE",
    physical_weight: Number(input.physical_weight || config.default_weight_grams || 500),
    pickup_or_dropoff: input.pickup_or_dropoff || sender.pickup_or_dropoff || "DROPOFF",
    receiver_add_line_1: input.receiver_add_line_1,
    receiver_add_line_2: input.receiver_add_line_2 || "",
    receiver_city: input.receiver_city,
    receiver_mobile_no: input.receiver_mobile_no.replace(/\D/g, "").slice(-10),
    receiver_name: input.receiver_name,
    receiver_pincode: input.receiver_pincode.replace(/\D/g, "").slice(0, 6),
    receiver_state: input.receiver_state,
    sender_add_line_1: sender.sender_add_line_1,
    sender_add_line_2: sender.sender_add_line_2 || "",
    sender_city: sender.sender_city,
    sender_mobile_no: sender.sender_mobile_no.replace(/\D/g, "").slice(-10),
    sender_name: sender.sender_name,
    sender_pincode: sender.sender_pincode.replace(/\D/g, "").slice(0, 6),
    sender_state: sender.sender_state,
    source_office_id: sender.source_office_id || "",
    value_for_codr_cod: Number(input.value_for_codr_cod || 0),
    value_of_insurance: String(input.value_of_insurance ?? "0"),
  };

  return indiaPostFetch<IndiaPostUnifiedBookingResponse>(
    config,
    `/v1/booking/unified/${encodeURIComponent(config.custom_id)}`,
    {
      method: "POST",
      body: JSON.stringify({ article }),
    }
  );
}

/**
 * POST /v1/label/create/domestic
 * Generates/retries a printable domestic PDF address label for an existing barcode.
 */
export async function createDomesticAddressLabel(
  config: IndiaPostConfig,
  payload: IndiaPostDomesticLabelPayload
): Promise<{ content_type: string; data: string; file_name: string }> {
  const token = await getValidIndiaPostAccessToken(config);
  const url = `${normalizeBaseUrl(config.base_url)}/v1/label/create/domestic`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      booking_type: "COM",
      channel_type: "E",
      user_type: "R",
      identifier: "Domestic",
      size: "A7",
      ...payload,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new IndiaPostApiError(
      `Label generation failed (HTTP ${res.status}): ${errText.slice(0, 200)}`,
      res.status
    );
  }

  const contentType = res.headers.get("content-type") || "application/pdf";
  let base64 = "";
  if (contentType.includes("application/pdf")) {
    const buf = Buffer.from(await res.arrayBuffer());
    base64 = buf.toString("base64");
  } else {
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as { data?: string };
      base64 = parsed.data || text;
    } catch {
      base64 = Buffer.from(text, "utf8").toString("base64");
    }
  }

  return {
    content_type: "application/pdf",
    data: base64,
    file_name: `${payload.barcode_no}.pdf`,
  };
}

/** GET /v1/tracking/{trackingNumber} */
export async function trackIndiaPostArticle(
  config: IndiaPostConfig,
  trackingNumber: string
): Promise<IndiaPostTrackingResponse> {
  const clean = trackingNumber.trim().toUpperCase();
  if (!clean) {
    throw new IndiaPostApiError("Tracking number is required.", 400);
  }
  return indiaPostFetch<IndiaPostTrackingResponse>(
    config,
    `/v1/tracking/${encodeURIComponent(clean)}`,
    { method: "GET" }
  );
}

/** POST /v1/tracking/bulk */
export async function trackIndiaPostBulk(
  config: IndiaPostConfig,
  trackingNumbers: string[]
): Promise<IndiaPostTrackingResponse> {
  const cleaned = trackingNumbers
    .map((n) => n.trim().toUpperCase())
    .filter(Boolean);
  if (cleaned.length === 0) {
    throw new IndiaPostApiError("Provide at least one tracking number.", 400);
  }
  return indiaPostFetch<IndiaPostTrackingResponse>(config, "/v1/tracking/bulk", {
    method: "POST",
    body: JSON.stringify({ bulk: cleaned }),
  });
}

/** GET /v1/contract/billing/effective-balance/{customer_id}/{contract_id} */
export async function getIndiaPostEffectiveBalance(
  config: IndiaPostConfig
): Promise<IndiaPostBalanceResponse> {
  if (!config.custom_id || !config.contract_id) {
    throw new IndiaPostApiError(
      "Both Customer ID and Contract ID are required to fetch wallet balance.",
      400
    );
  }
  return indiaPostFetch<IndiaPostBalanceResponse>(
    config,
    `/v1/contract/billing/effective-balance/${encodeURIComponent(
      config.custom_id
    )}/${encodeURIComponent(config.contract_id)}`,
    { method: "GET" }
  );
}
