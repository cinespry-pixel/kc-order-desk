import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getIntegrationsAndSettings,
  listOrdersForSession,
  listTeamProfiles,
} from "@/lib/data-repository";
import { runMarketingCopilotPrompt } from "@/lib/marketing/copilot";
import { executeFlowRun } from "@/lib/marketing/flow-engine";
import {
  MARKETING_PROVIDER_CATALOG,
  analyzeSmsText,
  redactSensitiveFields,
  testMarketingProviderConnection,
} from "@/lib/marketing/providers";
import type {
  CampaignSimulationResult,
  InstagramAutoRule,
  InstagramDebugLog,
  LifecycleStage,
  MarketingApiLog,
  MarketingCampaign,
  MarketingChannel,
  MarketingContact,
  MarketingConversation,
  MarketingFlow,
  MarketingFlowRun,
  MarketingGlobalControls,
  MarketingMessage,
  MarketingOverviewMetrics,
  MarketingProviderConfig,
  MarketingSegment,
  MarketingSocialPost,
  MarketingTemplate,
  VoiceAgent,
  VoiceCallRecord,
} from "@/lib/marketing/types";
import { dispatchWhatsAppMessage, getWhatsAppServerConfig } from "@/lib/integrations/whatsapp";
import type { SessionContext } from "@/lib/types";

const DEFAULT_CONTROLS: MarketingGlobalControls = {
  emergency_stop: false,
  sandbox_mode: true,
  require_campaign_approval: true,
  daily_spend_limit_inr: 15000,
  default_frequency_cap_hours: 24,
  quiet_hours_start: "21:00",
  quiet_hours_end: "09:00",
  attribution_window_days: 7,
  branches: ["Main Flagship", "T. Nagar Silk Showroom", "Madurai Heritage", "Online Shopify"],
};

export const SYSTEM_SEGMENTS: Omit<MarketingSegment, "member_count">[] = [
  {
    id: "seg-new-customers",
    name: "New Customers",
    slug: "new-customers",
    description: "First-time buyers with 1 order",
    filter_rules: { lifecycle: ["new_customer"], max_orders: 1 },
    is_system: true,
  },
  {
    id: "seg-repeat-customers",
    name: "Repeat Customers",
    slug: "repeat-customers",
    description: "Loyal buyers with 2+ orders",
    filter_rules: { min_orders: 2 },
    is_system: true,
  },
  {
    id: "seg-vip",
    name: "VIP Customers",
    slug: "vip-customers",
    description: "Total spend ₹15,000+ or tagged VIP",
    filter_rules: { min_spent: 15000, lifecycle: ["vip"] },
    is_system: true,
  },
  {
    id: "seg-high-value",
    name: "High-Value Customers",
    slug: "high-value",
    description: "Cumulative spend ₹8,000+",
    filter_rules: { min_spent: 8000 },
    is_system: true,
  },
  {
    id: "seg-abandoned",
    name: "Abandoned Checkout",
    slug: "abandoned-checkout",
    description: "Contacts tagged with abandoned checkout",
    filter_rules: { tags: ["abandoned_checkout"] },
    is_system: true,
  },
  {
    id: "seg-inactive",
    name: "Inactive (30d+)",
    slug: "inactive-customers",
    description: "No order or reply in 30+ days",
    filter_rules: { lifecycle: ["inactive", "at_risk"], inactive_days: 30 },
    is_system: true,
  },
  {
    id: "seg-cod",
    name: "Frequent COD Customers",
    slug: "frequent-cod",
    description: "Orders placed via Cash on Delivery",
    filter_rules: { tags: ["COD Buyer"] },
    is_system: true,
  },
  {
    id: "seg-family-combo",
    name: "Family Combo Customers",
    slug: "family-combo",
    description: "Purchased family combo packs",
    filter_rules: { tags: ["Family Combo"] },
    is_system: true,
  },
  {
    id: "seg-wedding",
    name: "Wedding Shoppers",
    slug: "wedding-shoppers",
    description: "Bridal sarees, gift sets & muhurtham buyers",
    filter_rules: { tags: ["Wedding"] },
    is_system: true,
  },
  {
    id: "seg-intl",
    name: "International Customers",
    slug: "international",
    description: "Shipments outside India",
    filter_rules: { tags: ["International"] },
    is_system: true,
  },
  {
    id: "seg-wholesale",
    name: "Wholesale Customers",
    slug: "wholesale",
    description: "Bulk buyers & trade inquiries",
    filter_rules: { tags: ["Wholesale"] },
    is_system: true,
  },
  {
    id: "seg-wa-optin",
    name: "WhatsApp Opted-In",
    slug: "whatsapp-opt-in",
    description: "Contacts with explicit WhatsApp consent",
    filter_rules: { require_opt_in: "whatsapp" },
    is_system: true,
  },
];

async function getDevMarketingState() {
  const dev = await import("@/lib/dev-fixtures");
  const state = dev.readDevState();
  if (!state.marketing) {
    state.marketing = {
      contacts: [],
      segments: [],
      conversations: [],
      messages: [],
      templates: [],
      campaigns: [],
      instagramRules: [],
      instagramLogs: [],
      flows: [],
      flowRuns: [],
      socialPosts: [],
      voiceAgents: [],
      voiceCalls: [],
      providers: {},
      apiLogs: [],
      controls: { ...DEFAULT_CONTROLS },
    };
    dev.writeDevState(state);
  }
  return { dev, state, m: state.marketing };
}

function contactMatchesSegment(c: MarketingContact, seg: Omit<MarketingSegment, "member_count">): boolean {
  const r = seg.filter_rules;
  if (typeof r.min_orders === "number" && c.total_orders < r.min_orders) return false;
  if (typeof r.max_orders === "number" && c.total_orders > r.max_orders) return false;
  if (typeof r.min_spent === "number" && c.total_spent < r.min_spent) {
    if (!(r.lifecycle?.includes("vip") && c.lifecycle_stage === "vip")) return false;
  }
  if (r.lifecycle && r.lifecycle.length > 0 && !r.lifecycle.includes(c.lifecycle_stage) && !r.min_spent) {
    return false;
  }
  if (r.tags && r.tags.length > 0) {
    const tagSet = new Set(c.tags.map((t) => t.toLowerCase()));
    if (!r.tags.some((t) => tagSet.has(t.toLowerCase()))) return false;
  }
  if (r.require_opt_in === "whatsapp" && !c.whatsapp_opt_in) return false;
  if (r.require_opt_in === "email" && !c.email_opt_in) return false;
  if (r.require_opt_in === "sms" && !c.sms_opt_in) return false;
  if (r.branch && r.branch !== "All Branches" && c.branch !== r.branch) return false;
  return true;
}

export async function recordMarketingApiLog(
  session: SessionContext,
  entry: Omit<MarketingApiLog, "id" | "correlation_id" | "created_at">
) {
  const logRow: MarketingApiLog = {
    id: crypto.randomUUID(),
    correlation_id: `kc_${crypto.randomUUID().slice(0, 12)}`,
    category: entry.category,
    provider: entry.provider,
    endpoint: entry.endpoint,
    method: entry.method,
    status_code: entry.status_code,
    duration_ms: entry.duration_ms,
    request_payload: redactSensitiveFields(entry.request_payload),
    response_payload: redactSensitiveFields(entry.response_payload),
    error_message: entry.error_message,
    retry_count: entry.retry_count,
    status: entry.status,
    created_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.apiLogs.unshift(logRow as unknown as Record<string, unknown>);
    m.apiLogs = m.apiLogs.slice(0, 200);
    dev.writeDevState(state);
    return logRow;
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("marketing_api_logs").insert(logRow);
  }
  return logRow;
}

export async function getMarketingGlobalControls(
  session: SessionContext
): Promise<MarketingGlobalControls> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return { ...DEFAULT_CONTROLS, ...(m.controls || {}) };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return DEFAULT_CONTROLS;
  const { data } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "marketing_global_controls")
    .maybeSingle();
  return {
    ...DEFAULT_CONTROLS,
    ...((data?.value as Partial<MarketingGlobalControls>) || {}),
  };
}

export async function saveMarketingGlobalControls(
  session: SessionContext,
  patch: Partial<MarketingGlobalControls>
): Promise<MarketingGlobalControls> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify Marketing controls");
  }
  const prev = await getMarketingGlobalControls(session);
  const next = { ...prev, ...patch };
  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.controls = next;
    dev.writeDevState(state);
    return next;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  await admin.from("application_settings").upsert({
    key: "marketing_global_controls",
    value: next,
    updated_by: session.user.id,
  });
  return next;
}

export async function listMarketingContactsAndSegments(session: SessionContext): Promise<{
  contacts: MarketingContact[];
  segments: MarketingSegment[];
}> {
  let contacts: MarketingContact[] = [];
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    contacts = (m.contacts as unknown as MarketingContact[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("marketing_contacts")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1000);
      contacts = (data || []).map((r) => ({
        ...(r as MarketingContact),
        total_spent: Number(r.total_spent || 0),
      }));
    }
  }

  const segments: MarketingSegment[] = SYSTEM_SEGMENTS.map((s) => ({
    ...s,
    member_count: contacts.filter((c) => contactMatchesSegment(c, s)).length,
  }));

  return { contacts, segments };
}

export async function upsertMarketingContact(
  session: SessionContext,
  input: Partial<MarketingContact> & { full_name: string }
): Promise<MarketingContact> {
  if (!["team_lead", "ecommerce_manager", "staff"].includes(session.user.role_id)) {
    throw new Error("Insufficient permission to edit CRM contacts");
  }
  const nowIso = new Date().toISOString();
  const base: MarketingContact = {
    id: input.id || crypto.randomUUID(),
    shopify_customer_id: input.shopify_customer_id || null,
    full_name: input.full_name,
    email: input.email || null,
    phone_e164: input.phone_e164 || null,
    instagram_handle: input.instagram_handle || null,
    branch: input.branch || "Main Flagship",
    preferred_language: input.preferred_language || "en",
    preferred_channel: input.preferred_channel || "whatsapp",
    tags: input.tags || [],
    custom_fields: input.custom_fields || {},
    lifecycle_stage: input.lifecycle_stage || "lead",
    lead_score: input.lead_score ?? 25,
    total_orders: input.total_orders ?? 0,
    total_spent: input.total_spent ?? 0,
    last_order_at: input.last_order_at || null,
    whatsapp_opt_in: Boolean(input.whatsapp_opt_in),
    email_opt_in: Boolean(input.email_opt_in),
    sms_opt_in: Boolean(input.sms_opt_in),
    voice_opt_in: Boolean(input.voice_opt_in),
    suppressed: Boolean(input.suppressed),
    consent_history: input.consent_history || [
      {
        channel: input.preferred_channel || "whatsapp",
        opted_in: Boolean(input.whatsapp_opt_in || input.email_opt_in || input.sms_opt_in),
        source: "crm_manual",
        at: nowIso,
      },
    ],
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const list = m.contacts as unknown as MarketingContact[];
    const idx = list.findIndex((c) => c.id === base.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...base, created_at: list[idx].created_at, updated_at: nowIso };
    } else {
      list.unshift(base);
    }
    dev.writeDevState(state);
    return list.find((c) => c.id === base.id) || base;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_contacts")
    .upsert({
      id: base.id,
      shopify_customer_id: base.shopify_customer_id,
      full_name: base.full_name,
      email: base.email,
      phone_e164: base.phone_e164,
      instagram_handle: base.instagram_handle,
      branch: base.branch,
      preferred_language: base.preferred_language,
      preferred_channel: base.preferred_channel,
      tags: base.tags,
      lifecycle_stage: base.lifecycle_stage,
      lead_score: base.lead_score,
      total_orders: base.total_orders,
      total_spent: base.total_spent,
      whatsapp_opt_in: base.whatsapp_opt_in,
      email_opt_in: base.email_opt_in,
      sms_opt_in: base.sms_opt_in,
      voice_opt_in: base.voice_opt_in,
      suppressed: base.suppressed,
      consent_history: base.consent_history,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { ...(data as MarketingContact), total_spent: Number(data.total_spent || 0) };
}

export async function syncContactsFromShopifyOrders(session: SessionContext): Promise<{
  synced: number;
}> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can run Shopify CRM sync");
  }
  const [orders, { contacts }] = await Promise.all([
    listOrdersForSession(session),
    listMarketingContactsAndSegments(session),
  ]);

  // Aggregate by verified identifier (normalized phone or normalized email — never fuzzy name!)
  const agg = new Map<
    string,
    {
      full_name: string;
      email: string | null;
      phone_e164: string | null;
      total_orders: number;
      total_spent: number;
      last_order_at: string;
      tags: Set<string>;
      branch: string;
    }
  >();

  for (const o of orders) {
    if (o.is_cancelled) continue;
    const rawPhone = (o.customer_phone || "").replace(/\s+/g, "");
    const phone =
      rawPhone.startsWith("+")
        ? rawPhone
        : /^\d{10}$/.test(rawPhone)
          ? `+91${rawPhone}`
          : null;
    const email = o.customer_email?.trim().toLowerCase() || null;
    const key = phone || email;
    if (!key) continue;

    const prev = agg.get(key);
    const itemTitles = o.items.map((i) => i.product_title).join(" ");
    const tags = new Set<string>(prev?.tags || []);
    if (o.shopify_payment_status === "pending") tags.add("COD Buyer");
    if (/combo|family/i.test(itemTitles)) tags.add("Family Combo");
    if (/wedding|silk|muhurtham|bridal/i.test(itemTitles)) tags.add("Wedding");
    if (o.shipping_address?.country && !/india/i.test(o.shipping_address.country)) {
      tags.add("International");
    }

    agg.set(key, {
      full_name: o.customer_name || prev?.full_name || "Customer",
      email: email || prev?.email || null,
      phone_e164: phone || prev?.phone_e164 || null,
      total_orders: (prev?.total_orders || 0) + 1,
      total_spent: Math.round(((prev?.total_spent || 0) + Number(o.total_amount || 0)) * 100) / 100,
      last_order_at:
        !prev || o.shopify_created_at > prev.last_order_at
          ? o.shopify_created_at
          : prev.last_order_at,
      tags,
      branch: "Online Shopify",
    });
  }

  let synced = 0;
  for (const [, rec] of agg) {
    const existing = contacts.find(
      (c) =>
        (rec.phone_e164 && c.phone_e164 === rec.phone_e164) ||
        (rec.email && c.email?.toLowerCase() === rec.email)
    );
    const stage: LifecycleStage =
      rec.total_spent >= 15000
        ? "vip"
        : rec.total_orders >= 2
          ? "repeat"
          : "new_customer";
    await upsertMarketingContact(session, {
      ...existing,
      id: existing?.id,
      full_name: rec.full_name,
      email: rec.email,
      phone_e164: rec.phone_e164,
      branch: existing?.branch || rec.branch,
      tags: Array.from(new Set([...(existing?.tags || []), ...rec.tags])),
      lifecycle_stage: stage,
      lead_score: Math.min(100, 30 + rec.total_orders * 15 + Math.floor(rec.total_spent / 2000)),
      total_orders: rec.total_orders,
      total_spent: rec.total_spent,
      last_order_at: rec.last_order_at,
      email_opt_in: existing?.email_opt_in ?? Boolean(rec.email),
    });
    synced++;
  }

  await recordMarketingApiLog(session, {
    category: "shopify",
    provider: "shopify_marketing",
    endpoint: "syncContactsFromShopifyOrders",
    method: "POST",
    status_code: 200,
    duration_ms: 45,
    request_payload: { orders_scanned: orders.length },
    response_payload: { contacts_synced: synced },
    error_message: null,
    retry_count: 0,
    status: "ok",
  });

  return { synced };
}

export async function listMarketingProviders(
  session: SessionContext
): Promise<MarketingProviderConfig[]> {
  const existingMap: Record<
    string,
    {
      status: "unconfigured" | "configured" | "connected" | "error";
      config: Record<string, string | boolean | number>;
      has_secrets: boolean;
      last_tested_at: string | null;
      last_error: string | null;
    }
  > = {};

  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    for (const [k, v] of Object.entries(m.providers || {})) {
      existingMap[k] = {
        status: v.status,
        config: v.config || {},
        has_secrets: Object.values(v.secrets || {}).some(Boolean),
        last_tested_at: v.last_tested_at || null,
        last_error: v.last_error || null,
      };
    }
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.from("marketing_providers").select("*");
      if (!error && data) {
        for (const row of data) {
          const sec = (row.secrets_encrypted || {}) as Record<string, unknown>;
          existingMap[row.provider_key] = {
            status: row.status,
            config: (row.config || {}) as Record<string, string | boolean | number>,
            has_secrets: Object.values(sec).some(Boolean),
            last_tested_at: row.last_tested_at || null,
            last_error: row.last_error || null,
          };
        }
      } else {
        // Resilient fallback to application_settings if 0007_marketing_os.sql is not yet applied
        const { data: fallbackRow } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "marketing_providers_state")
          .maybeSingle();
        const fbMap = (fallbackRow?.value || {}) as Record<
          string,
          {
            status?: "unconfigured" | "configured" | "connected" | "error";
            config?: Record<string, string | boolean | number>;
            secrets?: Record<string, string>;
            last_tested_at?: string | null;
            last_error?: string | null;
          }
        >;
        for (const [k, v] of Object.entries(fbMap)) {
          existingMap[k] = {
            status: v.status || "configured",
            config: v.config || {},
            has_secrets: Object.values(v.secrets || {}).some(Boolean),
            last_tested_at: v.last_tested_at || null,
            last_error: v.last_error || null,
          };
        }
      }
    }
  }

  // Inherit existing KC Shopify & WhatsApp settings cleanly without duplicating secrets
  const coreSettings = await getIntegrationsAndSettings(session);
  if (coreSettings.shopifyStore?.is_connected && !existingMap["shopify_marketing"]) {
    existingMap["shopify_marketing"] = {
      status: "connected",
      config: { shop_domain: coreSettings.shopifyStore.shop_domain },
      has_secrets: Boolean(coreSettings.shopifyStore.has_admin_token),
      last_tested_at: coreSettings.shopifyStore.last_health_check_at || null,
      last_error: null,
    };
  }
  if (
    coreSettings.settings.whatsapp_config.has_access_token &&
    !coreSettings.settings.whatsapp_config.dry_run &&
    !existingMap["whatsapp_cloud"]
  ) {
    existingMap["whatsapp_cloud"] = {
      status: "connected",
      config: {
        phone_number_id: coreSettings.settings.whatsapp_config.phone_number_id || "",
        business_account_id: coreSettings.settings.whatsapp_config.business_account_id || "",
      },
      has_secrets: true,
      last_tested_at: coreSettings.settings.whatsapp_config.last_verified_at || null,
      last_error: null,
    };
  }

  return MARKETING_PROVIDER_CATALOG.map((meta) => {
    const cur = existingMap[meta.provider_key];
    return {
      ...meta,
      status: cur?.status || "unconfigured",
      config: cur?.config || {},
      has_secrets: Boolean(cur?.has_secrets),
      last_tested_at: cur?.last_tested_at || null,
      last_error: cur?.last_error || null,
    };
  });
}

export async function saveOrTestMarketingProvider(
  session: SessionContext,
  input: {
    provider_key: string;
    action: "save" | "test" | "disconnect";
    config: Record<string, string | boolean | number>;
    secrets: Record<string, string>;
  }
) {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify Marketing Integration credentials");
  }
  const meta = MARKETING_PROVIDER_CATALOG.find((p) => p.provider_key === input.provider_key);
  if (!meta) throw new Error("Unknown provider");

  let nextConfig: Record<string, string | boolean | number> = input.config;
  let nextSecrets: Record<string, string> = {};

  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    const prev = m.providers[input.provider_key];
    nextConfig = { ...(prev?.config || {}), ...input.config };
    nextSecrets = { ...(prev?.secrets || {}) };
    for (const [k, v] of Object.entries(input.secrets)) {
      if (v.trim()) nextSecrets[k] = v.trim();
    }
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data: prev, error: prevErr } = await admin
        .from("marketing_providers")
        .select("*")
        .eq("provider_key", input.provider_key)
        .maybeSingle();

      if (!prevErr) {
        nextConfig = {
          ...((prev?.config as Record<string, string | boolean | number>) || {}),
          ...input.config,
        };
        nextSecrets = { ...((prev?.secrets_encrypted as Record<string, string>) || {}) };
      } else {
        const { data: fbRow } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "marketing_providers_state")
          .maybeSingle();
        const fbMap = (fbRow?.value || {}) as Record<
          string,
          { config?: Record<string, string | boolean | number>; secrets?: Record<string, string> }
        >;
        const fbPrev = fbMap[input.provider_key];
        nextConfig = { ...(fbPrev?.config || {}), ...input.config };
        nextSecrets = { ...(fbPrev?.secrets || {}) };
      }
      for (const [k, v] of Object.entries(input.secrets)) {
        if (v.trim()) nextSecrets[k] = v.trim();
      }
    }
  }

  let status: "unconfigured" | "configured" | "connected" | "error" = "configured";
  let lastTestedAt: string | null =
    nextConfig.connection_mode === "manual" ? new Date().toISOString() : null;
  let lastError: string | null = null;
  let message =
    nextConfig.connection_mode === "manual"
      ? `${meta.display_name} saved in Manual Configuration mode.`
      : `${meta.display_name} saved.`;

  if (input.action === "disconnect") {
    status = "unconfigured";
    nextConfig = {};
    nextSecrets = {};
    lastTestedAt = null;
    message = `${meta.display_name} disconnected.`;
  } else if (input.action === "test") {
    const res = await testMarketingProviderConnection(input.provider_key, nextConfig, nextSecrets);
    status = res.status;
    lastTestedAt = new Date().toISOString();
    lastError = res.ok ? null : res.message;
    message = res.message;
  }

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.providers[input.provider_key] = {
      status,
      config: nextConfig,
      secrets: nextSecrets,
      last_tested_at: lastTestedAt,
      last_error: lastError,
    };
    dev.writeDevState(state);
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { error: upsertErr } = await admin.from("marketing_providers").upsert(
        {
          provider_key: input.provider_key,
          category: meta.category,
          display_name: meta.display_name,
          status,
          config: nextConfig,
          secrets_encrypted: nextSecrets,
          last_tested_at: lastTestedAt,
          last_error: lastError,
          updated_by: session.user.id,
        },
        { onConflict: "provider_key" }
      );
      if (upsertErr) {
        const { data: fbRow } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "marketing_providers_state")
          .maybeSingle();
        const fbMap = { ...((fbRow?.value as Record<string, unknown>) || {}) };
        fbMap[input.provider_key] = {
          status,
          config: nextConfig,
          secrets: nextSecrets,
          last_tested_at: lastTestedAt,
          last_error: lastError,
        };
        const { error: fbErr } = await admin.from("application_settings").upsert(
          {
            key: "marketing_providers_state",
            value: fbMap,
            updated_by: session.user.id,
          },
          { onConflict: "key" }
        );
        if (fbErr) throw new Error(fbErr.message);
      }
    }
  }

  await recordMarketingApiLog(session, {
    category: meta.category,
    provider: input.provider_key,
    endpoint: `provider.${input.action}`,
    method: "POST",
    status_code: status === "error" ? 400 : 200,
    duration_ms: 85,
    request_payload: { config: nextConfig, ...nextSecrets },
    response_payload: { status, message },
    error_message: lastError,
    retry_count: 0,
    status: status === "error" ? "failed" : "ok",
  });

  const providers = await listMarketingProviders(session);
  const provider = providers.find((p) => p.provider_key === input.provider_key) || null;
  return { providers, provider, message, ok: status !== "error" };
}

export async function getStoredAiProviderSecrets(session: SessionContext): Promise<{
  geminiKey: string | null;
  geminiModel: string;
  groqKey: string | null;
  groqModel: string;
  openaiKey: string | null;
  openaiModel: string;
}> {
  let geminiKey: string | null = process.env.GEMINI_API_KEY || null;
  let geminiModel = "gemini-2.5-flash";
  let groqKey: string | null = process.env.GROQ_API_KEY || null;
  let groqModel = "llama-3.3-70b-versatile";
  let openaiKey: string | null = process.env.OPENAI_API_KEY || null;
  let openaiModel = "gpt-4o-mini";

  try {
    if (session.isDevFixture) {
      const { m } = await getDevMarketingState();
      const gp = m.providers["google_gemini"];
      const gq = m.providers["groq_ai"];
      const op = m.providers["openai_ai"];
      if (gp?.secrets?.api_key) geminiKey = gp.secrets.api_key;
      if (gp?.config?.model) geminiModel = String(gp.config.model);
      if (gq?.secrets?.api_key) groqKey = gq.secrets.api_key;
      if (gq?.config?.model) groqModel = String(gq.config.model);
      if (op?.secrets?.api_key) openaiKey = op.secrets.api_key;
      if (op?.config?.model) openaiModel = String(op.config.model);
    } else {
      const admin = createSupabaseAdminClient();
      if (admin) {
        const { data, error } = await admin
          .from("marketing_providers")
          .select("provider_key, config, secrets_encrypted")
          .in("provider_key", ["google_gemini", "groq_ai", "openai_ai"]);
        if (!error && data && data.length > 0) {
          for (const row of data) {
            const sec = (row.secrets_encrypted || {}) as Record<string, string>;
            const cfg = (row.config || {}) as Record<string, string>;
            if (row.provider_key === "google_gemini") {
              if (sec.api_key) geminiKey = sec.api_key;
              if (cfg.model) geminiModel = cfg.model;
            } else if (row.provider_key === "groq_ai") {
              if (sec.api_key) groqKey = sec.api_key;
              if (cfg.model) groqModel = cfg.model;
            } else if (row.provider_key === "openai_ai") {
              if (sec.api_key) openaiKey = sec.api_key;
              if (cfg.model) openaiModel = cfg.model;
            }
          }
        } else {
          const { data: fbRow } = await admin
            .from("application_settings")
            .select("value")
            .eq("key", "marketing_providers_state")
            .maybeSingle();
          const fbMap = (fbRow?.value || {}) as Record<
            string,
            { config?: Record<string, string>; secrets?: Record<string, string> }
          >;
          if (fbMap.google_gemini?.secrets?.api_key)
            geminiKey = fbMap.google_gemini.secrets.api_key;
          if (fbMap.google_gemini?.config?.model)
            geminiModel = String(fbMap.google_gemini.config.model);
          if (fbMap.groq_ai?.secrets?.api_key)
            groqKey = fbMap.groq_ai.secrets.api_key;
          if (fbMap.groq_ai?.config?.model)
            groqModel = String(fbMap.groq_ai.config.model);
          if (fbMap.openai_ai?.secrets?.api_key)
            openaiKey = fbMap.openai_ai.secrets.api_key;
          if (fbMap.openai_ai?.config?.model)
            openaiModel = String(fbMap.openai_ai.config.model);
        }
      }
    }
  } catch {
    // Non-blocking fallback to env / built-in engine
  }

  return { geminiKey, geminiModel, groqKey, groqModel, openaiKey, openaiModel };
}

export async function listMarketingTemplates(
  session: SessionContext,
  channel?: string
): Promise<MarketingTemplate[]> {
  let rows: MarketingTemplate[] = [];
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    rows = (m.templates as unknown as MarketingTemplate[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("marketing_templates")
        .select("*")
        .order("created_at", { ascending: false });
      rows = (data || []) as MarketingTemplate[];
    }
  }
  return channel ? rows.filter((t) => t.channel === channel) : rows;
}

export async function createMarketingTemplate(
  session: SessionContext,
  input: Omit<
    MarketingTemplate,
    "id" | "status" | "rejection_reason" | "provider_template_id" | "sent_count" | "conversion_count" | "created_at" | "updated_at" | "variables"
  >
): Promise<MarketingTemplate> {
  if (!["team_lead", "ecommerce_manager", "creative_staff"].includes(session.user.role_id)) {
    throw new Error("Insufficient permission to create templates");
  }
  const nowIso = new Date().toISOString();
  const vars = Array.from(
    new Set(Array.from(input.body.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1]))
  );
  const row: MarketingTemplate = {
    id: crypto.randomUUID(),
    channel: input.channel,
    name: input.name,
    category: input.category,
    language: input.language,
    status: input.channel === "email" ? "approved" : "pending",
    dlt_template_id: input.dlt_template_id || null,
    subject: input.subject || null,
    header_text: input.header_text || null,
    body: input.body,
    footer_text: input.footer_text || null,
    buttons: input.buttons || [],
    variables: vars,
    rejection_reason: null,
    provider_template_id: null,
    sent_count: 0,
    conversion_count: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.templates.unshift(row as unknown as Record<string, unknown>);
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_templates")
    .insert({ ...row, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MarketingTemplate;
}

export async function listMarketingCampaigns(
  session: SessionContext
): Promise<MarketingCampaign[]> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return (m.campaigns as unknown as MarketingCampaign[]) || [];
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("marketing_campaigns")
    .select("*")
    .order("created_at", { ascending: false });
  return (data || []).map((c) => ({
    ...(c as MarketingCampaign),
    budget_limit_inr: Number(c.budget_limit_inr || 0),
    estimated_cost_inr: Number(c.estimated_cost_inr || 0),
    actual_cost_inr: Number(c.actual_cost_inr || 0),
    attributed_revenue_inr: Number(c.attributed_revenue_inr || 0),
  }));
}

export async function simulateMarketingCampaign(
  session: SessionContext,
  params: {
    channel: MarketingChannel | "multi";
    segment_id?: string | null;
    body: string;
    template_name?: string | null;
    budget_limit_inr: number;
    frequency_cap_hours: number;
  }
): Promise<CampaignSimulationResult> {
  const [{ contacts, segments }, controls, templates, providers] = await Promise.all([
    listMarketingContactsAndSegments(session),
    getMarketingGlobalControls(session),
    listMarketingTemplates(session),
    listMarketingProviders(session),
  ]);

  const seg = params.segment_id
    ? segments.find((s) => s.id === params.segment_id)
    : undefined;
  const matched = seg
    ? contacts.filter((c) => contactMatchesSegment(c, seg))
    : contacts;

  let excludedNoConsent = 0;
  let excludedSuppressed = 0;
  let excludedMissing = 0;
  let eligible = 0;

  for (const c of matched) {
    if (c.suppressed) {
      excludedSuppressed++;
      continue;
    }
    if (params.channel === "whatsapp" || params.channel === "multi") {
      if (!c.phone_e164) {
        excludedMissing++;
        continue;
      }
      if (!c.whatsapp_opt_in) {
        excludedNoConsent++;
        continue;
      }
    } else if (params.channel === "email") {
      if (!c.email) {
        excludedMissing++;
        continue;
      }
      if (!c.email_opt_in) {
        excludedNoConsent++;
        continue;
      }
    } else if (params.channel === "sms") {
      if (!c.phone_e164) {
        excludedMissing++;
        continue;
      }
      if (!c.sms_opt_in) {
        excludedNoConsent++;
        continue;
      }
    } else if (params.channel === "voice") {
      if (!c.phone_e164) {
        excludedMissing++;
        continue;
      }
      if (!c.voice_opt_in) {
        excludedNoConsent++;
        continue;
      }
    }
    eligible++;
  }

  const unitCost =
    params.channel === "whatsapp"
      ? 0.85
      : params.channel === "sms"
        ? analyzeSmsText(params.body).estimatedCostPerSmsInr || 0.22
        : params.channel === "voice"
          ? 2.4
          : params.channel === "email"
            ? 0.08
            : 0.75;
  const estimatedCost = Math.round(eligible * unitCost * 100) / 100;
  const warnings: string[] = [];

  if (controls.emergency_stop) {
    warnings.push("Global Emergency Stop is currently active.");
  }
  if (estimatedCost > params.budget_limit_inr) {
    warnings.push(
      `Estimated cost ₹${estimatedCost} exceeds campaign budget cap ₹${params.budget_limit_inr}.`
    );
  }
  if (params.channel === "whatsapp") {
    const wa = providers.find((p) => p.provider_key === "whatsapp_cloud");
    if (!wa || wa.status === "unconfigured") {
      warnings.push("Meta WhatsApp Cloud API credentials are not connected yet.");
    }
  }
  if (params.channel === "sms") {
    const smsOk = providers.some(
      (p) => p.category === "sms" && (p.status === "connected" || p.status === "configured")
    );
    if (!smsOk) warnings.push("No DLT SMS provider (MSG91 / Exotel / Twilio) configured.");
    if (params.template_name) {
      const tmpl = templates.find((t) => t.name === params.template_name);
      if (tmpl && !tmpl.dlt_template_id) {
        warnings.push("Selected SMS template does not have a DLT Template ID yet.");
      }
    }
  }
  if (eligible === 0) {
    warnings.push("0 opted-in eligible contacts match this segment & channel.");
  }

  return {
    eligible_count: eligible,
    total_segment_count: matched.length,
    excluded_no_consent: excludedNoConsent,
    excluded_suppressed: excludedSuppressed,
    excluded_fatigue_shield: 0,
    excluded_missing_contact: excludedMissing,
    estimated_cost_inr: estimatedCost,
    currency: "INR",
    warnings,
    can_launch: !controls.emergency_stop && eligible > 0 && estimatedCost <= params.budget_limit_inr,
  };
}

export async function createMarketingCampaign(
  session: SessionContext,
  input: {
    name: string;
    channel: MarketingChannel | "multi";
    branch: string;
    segment_id?: string | null;
    template_name?: string | null;
    subject?: string | null;
    body: string;
    media_url?: string | null;
    cta_url?: string | null;
    scheduled_at?: string | null;
    quiet_hours_start: string;
    quiet_hours_end: string;
    frequency_cap_hours: number;
    budget_limit_inr: number;
    is_sandbox: boolean;
  }
): Promise<MarketingCampaign> {
  if (!["team_lead", "ecommerce_manager", "creative_staff"].includes(session.user.role_id)) {
    throw new Error("Insufficient permission to create marketing campaigns");
  }
  const sim = await simulateMarketingCampaign(session, input);
  const nowIso = new Date().toISOString();
  const row: MarketingCampaign = {
    id: crypto.randomUUID(),
    name: input.name,
    channel: input.channel,
    branch: input.branch,
    status: "draft",
    segment_id: input.segment_id || null,
    template_name: input.template_name || null,
    subject: input.subject || null,
    body: input.body,
    media_url: input.media_url || null,
    cta_url: input.cta_url || null,
    scheduled_at: input.scheduled_at || null,
    quiet_hours_start: input.quiet_hours_start,
    quiet_hours_end: input.quiet_hours_end,
    frequency_cap_hours: input.frequency_cap_hours,
    budget_limit_inr: input.budget_limit_inr,
    estimated_cost_inr: sim.estimated_cost_inr,
    actual_cost_inr: 0,
    recipients_targeted: sim.eligible_count,
    sent_count: 0,
    delivered_count: 0,
    read_count: 0,
    failed_count: 0,
    attributed_revenue_inr: 0,
    conversion_count: 0,
    approved_by: null,
    approved_at: null,
    created_by: session.user.id,
    is_sandbox: input.is_sandbox,
    metadata: { simulation: sim },
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.campaigns.unshift(row as unknown as Record<string, unknown>);
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_campaigns")
    .insert(row)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MarketingCampaign;
}

export async function mutateMarketingCampaign(
  session: SessionContext,
  id: string,
  action: "approve" | "launch" | "pause" | "resume" | "cancel" | "simulate"
): Promise<{ campaign: MarketingCampaign; simulation?: CampaignSimulationResult }> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can control campaign lifecycle");
  }
  const controls = await getMarketingGlobalControls(session);
  const campaigns = await listMarketingCampaigns(session);
  const target = campaigns.find((c) => c.id === id);
  if (!target) throw new Error("Campaign not found");

  if (action === "simulate") {
    const simulation = await simulateMarketingCampaign(session, target);
    return { campaign: target, simulation };
  }

  let nextStatus = target.status;
  let approvedBy = target.approved_by;
  let approvedAt = target.approved_at;
  let sentCount = target.sent_count;
  let failedCount = target.failed_count;

  if (action === "approve") {
    nextStatus = "approved";
    approvedBy = session.user.id;
    approvedAt = new Date().toISOString();
  } else if (action === "pause") {
    nextStatus = "paused";
  } else if (action === "resume") {
    nextStatus = "approved";
  } else if (action === "cancel") {
    nextStatus = "cancelled";
  } else if (action === "launch") {
    if (controls.emergency_stop) {
      throw new Error("Cannot launch campaign while Global Emergency Stop is active.");
    }
    if (controls.require_campaign_approval && !target.approved_by) {
      throw new Error("Campaign must be approved by Team Lead / Manager before launching.");
    }
    const sim = await simulateMarketingCampaign(session, target);
    if (!sim.can_launch) {
      throw new Error(sim.warnings[0] || "Campaign failed pre-launch safety simulation.");
    }

    if (target.is_sandbox || controls.sandbox_mode) {
      nextStatus = "completed";
      sentCount = sim.eligible_count;
    } else if (target.channel === "whatsapp") {
      const waConfig = getWhatsAppServerConfig();
      if (!waConfig || waConfig.dryRun) {
        throw new Error(
          "WhatsApp Cloud API live token required for non-sandbox launch. Configure credentials or enable Sandbox mode."
        );
      }
      const { contacts } = await listMarketingContactsAndSegments(session);
      for (const c of contacts.filter((ct) => ct.whatsapp_opt_in && ct.phone_e164 && !ct.suppressed)) {
        const res = await dispatchWhatsAppMessage(waConfig, {
          toE164: c.phone_e164!,
          renderedText: target.body.replace(/\{\{name\}\}/g, c.full_name),
        });
        if (res.ok) sentCount++;
        else failedCount++;
      }
      nextStatus = failedCount > 0 && sentCount === 0 ? "failed" : "completed";
    } else {
      throw new Error(
        `Live dispatch adapter for ${target.channel.toUpperCase()} requires verified provider credentials in Marketing Settings.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const updated: MarketingCampaign = {
    ...target,
    status: nextStatus,
    approved_by: approvedBy,
    approved_at: approvedAt,
    sent_count: sentCount,
    failed_count: failedCount,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const list = m.campaigns as unknown as MarketingCampaign[];
    const idx = list.findIndex((c) => c.id === id);
    if (idx >= 0) list[idx] = updated;
    dev.writeDevState(state);
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin
        .from("marketing_campaigns")
        .update({
          status: updated.status,
          approved_by: updated.approved_by,
          approved_at: updated.approved_at,
          sent_count: updated.sent_count,
          failed_count: updated.failed_count,
        })
        .eq("id", id);
    }
  }

  await recordMarketingApiLog(session, {
    category: "campaigns",
    provider: target.channel,
    endpoint: `campaign.${action}`,
    method: "PATCH",
    status_code: 200,
    duration_ms: 40,
    request_payload: { campaign_id: id, action },
    response_payload: { status: updated.status, sent_count: sentCount, failed_count: failedCount },
    error_message: null,
    retry_count: 0,
    status: "ok",
  });

  return { campaign: updated };
}

export async function listInboxThreads(session: SessionContext): Promise<{
  conversations: MarketingConversation[];
  messages: MarketingMessage[];
}> {
  const [{ contacts }, { profiles }] = await Promise.all([
    listMarketingContactsAndSegments(session),
    listTeamProfiles(session),
  ]);
  const contactMap = new Map(contacts.map((c) => [c.id, c]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.full_name]));

  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    const convs = ((m.conversations as unknown as MarketingConversation[]) || []).map((c) => ({
      ...c,
      contact: contactMap.get(c.contact_id) || null,
      assigned_to_name: c.assigned_to ? profileMap.get(c.assigned_to) || null : null,
      active_viewer_name: c.active_viewer_id ? profileMap.get(c.active_viewer_id) || null : null,
    }));
    return {
      conversations: convs,
      messages: (m.messages as unknown as MarketingMessage[]) || [],
    };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return { conversations: [], messages: [] };
  const [{ data: convData }, { data: msgData }] = await Promise.all([
    admin.from("marketing_conversations").select("*").order("updated_at", { ascending: false }).limit(200),
    admin.from("marketing_messages").select("*").order("created_at", { ascending: true }).limit(1000),
  ]);
  return {
    conversations: (convData || []).map((c) => ({
      ...(c as MarketingConversation),
      contact: contactMap.get(c.contact_id) || null,
      assigned_to_name: c.assigned_to ? profileMap.get(c.assigned_to) || null : null,
      active_viewer_name: c.active_viewer_id ? profileMap.get(c.active_viewer_id) || null : null,
    })),
    messages: (msgData || []) as MarketingMessage[],
  };
}

export async function handleInboxAction(
  session: SessionContext,
  input: {
    action: "send_reply" | "add_note" | "create_thread" | "assign" | "set_mode" | "set_status" | "claim_viewer";
    conversation_id?: string;
    contact_id?: string;
    channel?: MarketingChannel;
    body?: string;
    media_url?: string | null;
    template_name?: string | null;
    assigned_to?: string | null;
    mode?: "ai" | "human";
    status?: "open" | "pending" | "resolved" | "archived";
  }
) {
  if (session.user.role_id === "managing_director") {
    throw new Error("Managing Director has read-only access to customer conversations");
  }
  const nowIso = new Date().toISOString();

  if (input.action === "create_thread") {
    if (!input.contact_id || !input.channel) {
      throw new Error("Contact and channel are required to open a thread");
    }
    const thread: MarketingConversation = {
      id: crypto.randomUUID(),
      contact_id: input.contact_id,
      channel: input.channel,
      external_thread_id: null,
      branch: "Main Flagship",
      status: "open",
      mode: "human",
      assigned_to: session.user.id,
      priority: "normal",
      labels: [],
      intent: "inquiry",
      sla_due_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
      messaging_window_expires_at:
        input.channel === "whatsapp"
          ? new Date(Date.now() + 24 * 3600_000).toISOString()
          : null,
      last_customer_message_at: nowIso,
      last_message_preview: input.body || "New omnichannel thread started",
      unread_count: 0,
      active_viewer_id: session.user.id,
      active_viewer_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (session.isDevFixture) {
      const { dev, state, m } = await getDevMarketingState();
      m.conversations.unshift(thread as unknown as Record<string, unknown>);
      if (input.body) {
        m.messages.push({
          id: crypto.randomUUID(),
          conversation_id: thread.id,
          contact_id: input.contact_id,
          channel: input.channel,
          direction: "outbound",
          sender_type: "agent",
          sender_id: session.user.id,
          sender_name: session.user.full_name,
          message_type: "text",
          body: input.body,
          media_url: input.media_url || null,
          template_name: null,
          external_message_id: null,
          delivery_status: "sent",
          error_message: null,
          cost_inr: 0,
          metadata: {},
          created_at: nowIso,
        });
      }
      dev.writeDevState(state);
      return thread;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) throw new Error("Supabase Admin client not configured");
    const { contact: _ignored, ...dbThread } = thread;
    void _ignored;
    const { data, error } = await admin
      .from("marketing_conversations")
      .insert(dbThread)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (input.body) {
      await admin.from("marketing_messages").insert({
        conversation_id: data.id,
        contact_id: input.contact_id,
        channel: input.channel,
        direction: "outbound",
        sender_type: "agent",
        sender_id: session.user.id,
        sender_name: session.user.full_name,
        message_type: "text",
        body: input.body,
        delivery_status: "sent",
      });
    }
    return data as MarketingConversation;
  }

  if (!input.conversation_id) throw new Error("Conversation ID required");

  if (input.action === "send_reply" || input.action === "add_note") {
    if (!input.body?.trim()) throw new Error("Message body is required");
    const { conversations } = await listInboxThreads(session);
    const conv = conversations.find((c) => c.id === input.conversation_id);
    if (!conv) throw new Error("Conversation not found");

    const msg: MarketingMessage = {
      id: crypto.randomUUID(),
      conversation_id: conv.id,
      contact_id: conv.contact_id,
      channel: conv.channel,
      direction: input.action === "add_note" ? "internal_note" : "outbound",
      sender_type: "agent",
      sender_id: session.user.id,
      sender_name: session.user.full_name,
      message_type: input.template_name ? "template" : "text",
      body: input.body.trim(),
      media_url: input.media_url || null,
      template_name: input.template_name || null,
      external_message_id: null,
      delivery_status: input.action === "add_note" ? "delivered" : "sent",
      error_message: null,
      cost_inr: 0,
      metadata: {},
      created_at: nowIso,
    };

    if (session.isDevFixture) {
      const { dev, state, m } = await getDevMarketingState();
      m.messages.push(msg as unknown as Record<string, unknown>);
      const convList = m.conversations as unknown as MarketingConversation[];
      const target = convList.find((c) => c.id === conv.id);
      if (target) {
        if (input.action === "send_reply") target.last_message_preview = msg.body;
        target.unread_count = 0;
        target.updated_at = nowIso;
      }
      dev.writeDevState(state);
      return msg;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) throw new Error("Supabase Admin client not configured");
    const { data, error } = await admin.from("marketing_messages").insert(msg).select("*").single();
    if (error) throw new Error(error.message);
    if (input.action === "send_reply") {
      await admin
        .from("marketing_conversations")
        .update({ last_message_preview: msg.body, unread_count: 0 })
        .eq("id", conv.id);
    }
    return data as MarketingMessage;
  }

  // Thread metadata updates: assign / set_mode / set_status / claim_viewer
  const patch: Record<string, unknown> = { updated_at: nowIso };
  if (input.action === "assign") patch.assigned_to = input.assigned_to ?? null;
  if (input.action === "set_mode" && input.mode) patch.mode = input.mode;
  if (input.action === "set_status" && input.status) patch.status = input.status;
  if (input.action === "claim_viewer") {
    patch.active_viewer_id = session.user.id;
    patch.active_viewer_at = nowIso;
  }

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const convList = m.conversations as unknown as Record<string, unknown>[];
    const target = convList.find((c) => c.id === input.conversation_id);
    if (target) Object.assign(target, patch);
    dev.writeDevState(state);
    return target;
  }
  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("marketing_conversations").update(patch).eq("id", input.conversation_id);
  }
  return patch;
}

export async function listInstagramAutomation(session: SessionContext): Promise<{
  rules: InstagramAutoRule[];
  logs: InstagramDebugLog[];
}> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return {
      rules: (m.instagramRules as unknown as InstagramAutoRule[]) || [],
      logs: (m.instagramLogs as unknown as InstagramDebugLog[]) || [],
    };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return { rules: [], logs: [] };
  const [{ data: rules }, { data: logs }] = await Promise.all([
    admin.from("marketing_instagram_rules").select("*").order("priority", { ascending: true }),
    admin.from("marketing_instagram_logs").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  return {
    rules: (rules || []) as InstagramAutoRule[],
    logs: (logs || []) as InstagramDebugLog[],
  };
}

export async function saveInstagramRule(
  session: SessionContext,
  input: Omit<InstagramAutoRule, "id" | "trigger_count" | "created_at" | "updated_at"> & {
    id?: string;
  }
): Promise<InstagramAutoRule> {
  if (!["team_lead", "ecommerce_manager", "creative_staff"].includes(session.user.role_id)) {
    throw new Error("Insufficient permission to edit Instagram Auto DM rules");
  }
  const nowIso = new Date().toISOString();
  const row: InstagramAutoRule = {
    id: input.id || crypto.randomUUID(),
    name: input.name,
    account_handle: input.account_handle,
    trigger_type: input.trigger_type,
    media_id: input.media_id || null,
    media_thumbnail_url: input.media_thumbnail_url || null,
    media_caption: input.media_caption || null,
    keywords: input.keywords,
    match_mode: input.match_mode,
    public_reply_text: input.public_reply_text || null,
    dm_reply_text: input.dm_reply_text,
    product_id: input.product_id || null,
    ai_enabled: input.ai_enabled,
    languages: input.languages,
    working_hours_enabled: input.working_hours_enabled,
    working_start_ist: input.working_start_ist,
    working_end_ist: input.working_end_ist,
    priority: input.priority,
    is_active: input.is_active,
    trigger_count: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const list = m.instagramRules as unknown as InstagramAutoRule[];
    const idx = list.findIndex((r) => r.id === row.id);
    if (idx >= 0) {
      row.trigger_count = list[idx].trigger_count;
      list[idx] = { ...row, created_at: list[idx].created_at };
    } else {
      list.unshift(row);
    }
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_instagram_rules")
    .upsert({ ...row, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as InstagramAutoRule;
}

export async function runInstagramEventDebugger(
  session: SessionContext,
  event: {
    sender_handle: string;
    trigger_type: string;
    incoming_text: string;
    media_id?: string | null;
  }
): Promise<InstagramDebugLog> {
  const { rules } = await listInstagramAutomation(session);
  const startMs = Date.now();
  const normalizedText = event.incoming_text.toLowerCase();

  const matched = rules
    .filter((r) => r.is_active && r.trigger_type === event.trigger_type)
    .sort((a, b) => a.priority - b.priority)
    .find((r) => {
      if (r.media_id && event.media_id && r.media_id !== event.media_id) return false;
      if (r.match_mode === "any" || r.keywords.length === 0) return true;
      return r.keywords.some((kw) =>
        r.match_mode === "exact"
          ? normalizedText.trim() === kw.toLowerCase()
          : normalizedText.includes(kw.toLowerCase())
      );
    });

  const matchedKeyword = matched
    ? matched.keywords.find((kw) => normalizedText.includes(kw.toLowerCase())) || "*"
    : null;

  const logEntry: InstagramDebugLog = {
    id: crypto.randomUUID(),
    rule_id: matched?.id || null,
    rule_name: matched?.name,
    external_event_id: `ig_dbg_${Date.now()}`,
    sender_handle: event.sender_handle.replace(/^@+/, ""),
    trigger_type: event.trigger_type,
    matched_keyword: matchedKeyword,
    incoming_text: event.incoming_text,
    executed_action: matched
      ? `Prepared DM "${matched.dm_reply_text.slice(0, 64)}"${
          matched.public_reply_text ? " + Public comment reply" : ""
        }`
      : "No matching active rule found",
    api_response: {
      mode: "debugger_simulation",
      would_send_dm: Boolean(matched),
      requires_meta_oauth: true,
    },
    execution_ms: Math.max(4, Date.now() - startMs),
    status: matched ? "success" : "skipped",
    error_reason: matched ? null : "No active Instagram rule matched trigger & keyword",
    retry_count: 0,
    created_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.instagramLogs.unshift(logEntry as unknown as Record<string, unknown>);
    if (matched) {
      const ruleObj = (m.instagramRules as unknown as InstagramAutoRule[]).find(
        (r) => r.id === matched.id
      );
      if (ruleObj) ruleObj.trigger_count++;
    }
    dev.writeDevState(state);
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("marketing_instagram_logs").insert(logEntry);
      if (matched) {
        await admin
          .from("marketing_instagram_rules")
          .update({ trigger_count: matched.trigger_count + 1 })
          .eq("id", matched.id);
      }
    }
  }

  return logEntry;
}

export async function listMarketingFlows(session: SessionContext): Promise<{
  flows: MarketingFlow[];
  runs: MarketingFlowRun[];
}> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return {
      flows: (m.flows as unknown as MarketingFlow[]) || [],
      runs: (m.flowRuns as unknown as MarketingFlowRun[]) || [],
    };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return { flows: [], runs: [] };
  const [{ data: flows }, { data: runs }] = await Promise.all([
    admin.from("marketing_flows").select("*").order("updated_at", { ascending: false }),
    admin.from("marketing_flow_runs").select("*").order("started_at", { ascending: false }).limit(80),
  ]);
  return {
    flows: (flows || []) as MarketingFlow[],
    runs: (runs || []) as MarketingFlowRun[],
  };
}

export async function saveMarketingFlow(
  session: SessionContext,
  input: Omit<
    MarketingFlow,
    "id" | "status" | "version" | "execution_count" | "conversion_count" | "published_at" | "created_at" | "updated_at"
  > & { id?: string; publish?: boolean }
): Promise<MarketingFlow> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can build or publish automations");
  }
  const { flows } = await listMarketingFlows(session);
  const prev = input.id ? flows.find((f) => f.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const row: MarketingFlow = {
    id: prev?.id || input.id || crypto.randomUUID(),
    name: input.name,
    description: input.description || null,
    kind: input.kind,
    status: input.publish ? "published" : prev?.status || "draft",
    version: input.publish ? (prev?.version || 0) + 1 : prev?.version || 1,
    trigger_type: input.trigger_type,
    nodes: input.nodes,
    edges: input.edges,
    quiet_hours_enabled: input.quiet_hours_enabled,
    frequency_cap_hours: input.frequency_cap_hours,
    goal_type: input.goal_type || "order_placed",
    execution_count: prev?.execution_count || 0,
    conversion_count: prev?.conversion_count || 0,
    published_at: input.publish ? nowIso : prev?.published_at || null,
    created_at: prev?.created_at || nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const list = m.flows as unknown as MarketingFlow[];
    const idx = list.findIndex((f) => f.id === row.id);
    if (idx >= 0) list[idx] = row;
    else list.unshift(row);
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_flows")
    .upsert({ ...row, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MarketingFlow;
}

export async function runOrSimulateFlow(
  session: SessionContext,
  flowId: string,
  contactId?: string | null,
  isDryRun = true
): Promise<MarketingFlowRun> {
  const [{ flows }, { contacts }, controls] = await Promise.all([
    listMarketingFlows(session),
    listMarketingContactsAndSegments(session),
    getMarketingGlobalControls(session),
  ]);
  const flow = flows.find((f) => f.id === flowId);
  if (!flow) throw new Error("Automation flow not found");
  const contact = contactId ? contacts.find((c) => c.id === contactId) || null : contacts[0] || null;

  const result = executeFlowRun({ flow, contact, controls, isDryRun });
  const runRow: MarketingFlowRun = {
    id: crypto.randomUUID(),
    ...result,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    m.flowRuns.unshift(runRow as unknown as Record<string, unknown>);
    const flowObj = (m.flows as unknown as MarketingFlow[]).find((f) => f.id === flowId);
    if (flowObj && !isDryRun) flowObj.execution_count++;
    dev.writeDevState(state);
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("marketing_flow_runs").insert(runRow);
    }
  }
  return runRow;
}

export async function listSocialPosts(session: SessionContext): Promise<MarketingSocialPost[]> {
  const { profiles } = await listTeamProfiles(session);
  const pMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return ((m.socialPosts as unknown as MarketingSocialPost[]) || []).map((sp) => ({
      ...sp,
      assigned_to_name: sp.assigned_to ? pMap.get(sp.assigned_to) || null : null,
    }));
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("marketing_social_posts")
    .select("*")
    .order("created_at", { ascending: false });
  return (data || []).map((sp) => ({
    ...(sp as MarketingSocialPost),
    assigned_to_name: sp.assigned_to ? pMap.get(sp.assigned_to) || null : null,
  }));
}

export async function upsertSocialPost(
  session: SessionContext,
  input: Omit<
    MarketingSocialPost,
    "id" | "published_url" | "external_post_id" | "error_message" | "linked_task_id" | "created_at" | "updated_at"
  > & { id?: string; create_linked_task?: boolean }
): Promise<MarketingSocialPost> {
  if (session.user.role_id === "managing_director") {
    throw new Error("Managing Director has read-only access to Social Media Studio");
  }
  const nowIso = new Date().toISOString();
  const prevList = await listSocialPosts(session);
  const prev = input.id ? prevList.find((p) => p.id === input.id) : undefined;

  const row: MarketingSocialPost = {
    id: prev?.id || input.id || crypto.randomUUID(),
    title: input.title,
    platform: input.platform,
    format: input.format,
    branch: input.branch,
    campaign_name: input.campaign_name || null,
    stage: input.stage,
    caption: input.caption,
    hashtags: input.hashtags,
    language: input.language,
    media_url: input.media_url || null,
    thumbnail_url: input.thumbnail_url || null,
    tracking_url: input.tracking_url || null,
    scheduled_for: input.scheduled_for || null,
    published_url: prev?.published_url || null,
    external_post_id: prev?.external_post_id || null,
    error_message:
      input.stage === "published" && !prev?.external_post_id
        ? "Direct auto-publish requires verified platform OAuth token; marked for manual publish verification."
        : prev?.error_message || null,
    assigned_to: input.assigned_to || null,
    linked_task_id: prev?.linked_task_id || null,
    created_at: prev?.created_at || nowIso,
    updated_at: nowIso,
  };

  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    if (input.create_linked_task && input.assigned_to && !row.linked_task_id) {
      const taskId = dev.newUuid();
      state.teamTasks.unshift({
        id: taskId,
        title: `[Social ${input.platform.toUpperCase()}] ${input.title}`,
        description: input.caption.slice(0, 220) || "Social studio deliverable",
        category: input.format === "reel" || input.format === "video" ? "video_editing" : "content_design",
        priority: "normal",
        status: "todo",
        assigned_to: input.assigned_to,
        assigned_by: session.user.id,
        due_at: input.scheduled_for || null,
        reference_url: input.media_url || null,
        update_requested: false,
        update_request_note: null,
        update_requested_by: null,
        update_requested_at: null,
        last_update_at: null,
        completed_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      });
      row.linked_task_id = taskId;
    }
    const list = m.socialPosts as unknown as MarketingSocialPost[];
    const idx = list.findIndex((p) => p.id === row.id);
    if (idx >= 0) list[idx] = row;
    else list.unshift(row);
    dev.writeDevState(state);
    return row;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { assigned_to_name: _ignored, ...dbRow } = row;
  void _ignored;
  const { data, error } = await admin
    .from("marketing_social_posts")
    .upsert({ ...dbRow, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MarketingSocialPost;
}

export async function listVoiceStudioData(session: SessionContext): Promise<{
  agents: VoiceAgent[];
  calls: VoiceCallRecord[];
}> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return {
      agents: (m.voiceAgents as unknown as VoiceAgent[]) || [],
      calls: (m.voiceCalls as unknown as VoiceCallRecord[]) || [],
    };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return { agents: [], calls: [] };
  const [{ data: agents }, { data: calls }] = await Promise.all([
    admin.from("marketing_voice_agents").select("*").order("created_at", { ascending: false }),
    admin.from("marketing_voice_calls").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  return {
    agents: (agents || []) as VoiceAgent[],
    calls: (calls || []).map((c) => ({
      ...(c as VoiceCallRecord),
      cost_inr: Number(c.cost_inr || 0),
    })),
  };
}

export async function saveVoiceAgent(
  session: SessionContext,
  input: Omit<VoiceAgent, "id" | "pronunciation_dict" | "created_at" | "updated_at"> & {
    id?: string;
    pronunciation_dict?: Record<string, string>;
  }
): Promise<VoiceAgent> {
  if (session.user.role_id !== "team_lead") {
    throw new Error("Only Team Lead can create or modify AI Voice Agents");
  }
  const nowIso = new Date().toISOString();
  const row: VoiceAgent = {
    id: input.id || crypto.randomUUID(),
    name: input.name,
    phone_number: input.phone_number || null,
    telephony_provider: input.telephony_provider,
    stt_provider: input.stt_provider,
    tts_provider: input.tts_provider,
    llm_provider: input.llm_provider,
    language: input.language,
    personality: input.personality,
    system_prompt: input.system_prompt,
    pronunciation_dict: input.pronunciation_dict || {},
    knowledge_base: input.knowledge_base,
    disclosure_text: input.disclosure_text,
    barge_in_enabled: input.barge_in_enabled,
    record_consent_required: input.record_consent_required,
    is_active: input.is_active,
    created_at: nowIso,
    updated_at: nowIso,
  };
  if (session.isDevFixture) {
    const { dev, state, m } = await getDevMarketingState();
    const list = m.voiceAgents as unknown as VoiceAgent[];
    const idx = list.findIndex((a) => a.id === row.id);
    if (idx >= 0) list[idx] = { ...row, created_at: list[idx].created_at };
    else list.unshift(row);
    dev.writeDevState(state);
    return row;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client not configured");
  const { data, error } = await admin
    .from("marketing_voice_agents")
    .upsert({ ...row, created_by: session.user.id })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as VoiceAgent;
}

export async function listMarketingApiLogs(
  session: SessionContext
): Promise<MarketingApiLog[]> {
  if (session.isDevFixture) {
    const { m } = await getDevMarketingState();
    return (m.apiLogs as unknown as MarketingApiLog[]) || [];
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("marketing_api_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(150);
  return (data || []) as MarketingApiLog[];
}

export async function getMarketingOverviewMetrics(
  session: SessionContext,
  filters: { branch?: string; channel?: string } = {}
): Promise<MarketingOverviewMetrics> {
  const [
    { contacts },
    { conversations },
    campaignsAll,
    socialPosts,
    { calls },
    providers,
    controls,
    apiLogs,
  ] = await Promise.all([
    listMarketingContactsAndSegments(session),
    listInboxThreads(session),
    listMarketingCampaigns(session),
    listSocialPosts(session),
    listVoiceStudioData(session),
    listMarketingProviders(session),
    getMarketingGlobalControls(session),
    listMarketingApiLogs(session),
  ]);

  const branchOk = (b?: string) =>
    !filters.branch || filters.branch === "All Branches" || b === filters.branch;

  const campaigns = campaignsAll.filter(
    (c) =>
      branchOk(c.branch) &&
      (!filters.channel || filters.channel === "all" || c.channel === filters.channel)
  );
  const convFiltered = conversations.filter(
    (c) =>
      branchOk(c.branch) &&
      (!filters.channel || filters.channel === "all" || c.channel === filters.channel)
  );

  const channels: MarketingChannel[] = ["whatsapp", "instagram", "email", "sms", "voice"];
  const channelBreakdown = channels.map((ch) => {
    const chCamps = campaigns.filter((c) => c.channel === ch);
    return {
      channel: ch,
      sent: chCamps.reduce((s, c) => s + c.sent_count, 0),
      delivered: chCamps.reduce((s, c) => s + c.delivered_count, 0),
      revenue_inr: chCamps.reduce((s, c) => s + c.attributed_revenue_inr, 0),
      cost_inr: chCamps.reduce((s, c) => s + c.actual_cost_inr, 0),
    };
  });

  const sentTotal = campaigns.reduce((s, c) => s + c.sent_count, 0);
  const deliveredTotal = campaigns.reduce((s, c) => s + c.delivered_count, 0);
  const readTotal = campaigns.reduce((s, c) => s + c.read_count, 0);
  const failedTotal = campaigns.reduce((s, c) => s + c.failed_count, 0);
  const revenueTotal = campaigns.reduce((s, c) => s + c.attributed_revenue_inr, 0);
  const abandonedRecoveryRev = campaigns
    .filter((c) => /abandon|cart/i.test(c.name))
    .reduce((s, c) => s + c.attributed_revenue_inr, 0);
  const conversionsTotal = campaigns.reduce((s, c) => s + c.conversion_count, 0);
  const expenseTotal =
    campaigns.reduce((s, c) => s + c.actual_cost_inr, 0) +
    calls.reduce((s, cl) => s + cl.cost_inr, 0);

  return {
    total_conversations: convFiltered.length,
    pending_customer_replies: convFiltered.filter(
      (c) => c.status === "open" || c.status === "pending"
    ).length,
    ai_handled_conversations: convFiltered.filter((c) => c.mode === "ai").length,
    human_handled_conversations: convFiltered.filter((c) => c.mode === "human").length,
    active_campaigns: campaigns.filter((c) =>
      ["approved", "scheduled", "sending"].includes(c.status)
    ).length,
    messages_sent: sentTotal,
    messages_delivered: deliveredTotal,
    messages_read: readTotal,
    messages_failed: failedTotal,
    total_leads_generated: contacts.filter((c) => c.lifecycle_stage === "lead").length,
    total_contacts: contacts.length,
    campaign_attributed_revenue_inr: revenueTotal,
    abandoned_recovery_revenue_inr: abandonedRecoveryRev,
    scheduled_social_posts: socialPosts.filter((p) => p.stage === "scheduled").length,
    upcoming_campaigns: campaigns.filter((c) => c.status === "scheduled").length,
    voice_calls_total: calls.length,
    voice_calls_completed: calls.filter((c) => c.status === "completed").length,
    marketing_expenses_inr: Math.round(expenseTotal * 100) / 100,
    estimated_cost_per_conversion_inr:
      conversionsTotal > 0 ? Math.round((expenseTotal / conversionsTotal) * 100) / 100 : 0,
    channel_breakdown: channelBreakdown,
    connected_providers: providers.filter((p) => p.status === "connected").length,
    total_providers: providers.length,
    controls,
    activity_feed: apiLogs.slice(0, 12),
  };
}

export async function runMarketingCopilotQuery(
  session: SessionContext,
  prompt: string
) {
  const [{ contacts }, { conversations }, campaigns, overview] = await Promise.all([
    listMarketingContactsAndSegments(session),
    listInboxThreads(session),
    listMarketingCampaigns(session),
    getMarketingOverviewMetrics(session),
  ]);

  return runMarketingCopilotPrompt({
    prompt,
    contacts,
    conversations,
    campaigns,
    overview,
  });
}

export async function getIntegrationDoctorDiagnostics(session: SessionContext) {
  const [providers, apiLogs, controls] = await Promise.all([
    listMarketingProviders(session),
    listMarketingApiLogs(session),
    getMarketingGlobalControls(session),
  ]);

  const diagnostics: Array<{
    id: string;
    severity: "ok" | "warning" | "error";
    area: string;
    message: string;
    fixHint: string;
  }> = [];

  if (controls.emergency_stop) {
    diagnostics.push({
      id: "doc-estop",
      severity: "error",
      area: "Global Emergency Stop",
      message: "Emergency Stop is ON — all live outbound campaigns and flows are paused.",
      fixHint: "Disable Emergency Stop in Marketing Settings when ready to resume.",
    });
  }

  for (const p of providers) {
    if (p.status === "error") {
      diagnostics.push({
        id: `doc-${p.provider_key}`,
        severity: "error",
        area: p.display_name,
        message: p.last_error || "Provider connection failed verification.",
        fixHint: p.docs_note,
      });
    } else if (p.status === "unconfigured" && ["whatsapp_cloud", "shopify_marketing", "instagram_graph"].includes(p.provider_key)) {
      diagnostics.push({
        id: `doc-${p.provider_key}`,
        severity: "warning",
        area: p.display_name,
        message: "Core integration not connected yet.",
        fixHint: p.docs_note,
      });
    }
  }

  const recentErrors = apiLogs.filter((l) => l.status === "failed").slice(0, 5);
  for (const errLog of recentErrors) {
    diagnostics.push({
      id: `doc-log-${errLog.id}`,
      severity: "warning",
      area: `API Failure (${errLog.provider})`,
      message: errLog.error_message || `${errLog.endpoint} returned ${errLog.status_code}`,
      fixHint: "Inspect payload in Activity & API Logs and trigger safe retry after fixing credentials.",
    });
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      id: "doc-healthy",
      severity: "ok",
      area: "Platform Integrity",
      message: "All configured marketing adapters and guardrails report healthy status.",
      fixHint: "Connect additional channels anytime under Integrations & Settings.",
    });
  }

  return diagnostics;
}
