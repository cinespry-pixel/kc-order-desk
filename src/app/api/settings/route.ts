import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { getIntegrationsAndSettings } from "@/lib/data-repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { shopifyConfigSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiSession(["managing_director", "team_lead"]);
  if (!auth.ok) return auth.response;

  const data = await getIntegrationsAndSettings(auth.session);
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    section?: string;
    payload?: Record<string, unknown>;
  } | null;

  if (!body?.section || !body.payload) {
    return jsonError("Section and payload required", 400);
  }

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const nowIso = new Date().toISOString();

    if (body.section === "shopify_store") {
      const parsed = shopifyConfigSchema.safeParse(body.payload);
      if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid Shopify config", 400);
      state.shopifyStore = { ...state.shopifyStore, ...parsed.data };
    } else if (body.section === "schedule") {
      const { id, is_enabled, ist_time } = body.payload as {
        id: string;
        is_enabled?: boolean;
        ist_time?: string;
      };
      const sched = state.schedules.find((s) => s.id === id);
      if (!sched) return jsonError("Schedule not found", 404);
      if (typeof is_enabled === "boolean") sched.is_enabled = is_enabled;
      if (typeof ist_time === "string") sched.ist_time = ist_time;
    } else if (body.section === "escalation_rule") {
      const { id, is_enabled, threshold_hours, cooldown_hours, exclude_on_hold } =
        body.payload as {
          id: string;
          is_enabled?: boolean;
          threshold_hours?: number;
          cooldown_hours?: number;
          exclude_on_hold?: boolean;
        };
      const rule = state.escalationRules.find((r) => r.id === id);
      if (!rule) return jsonError("Escalation rule not found", 404);
      if (typeof is_enabled === "boolean") rule.is_enabled = is_enabled;
      if (typeof threshold_hours === "number") rule.threshold_hours = threshold_hours;
      if (typeof cooldown_hours === "number") rule.cooldown_hours = cooldown_hours;
      if (typeof exclude_on_hold === "boolean") rule.exclude_on_hold = exclude_on_hold;
    } else if (
      body.section === "company_profile" ||
      body.section === "working_calendar" ||
      body.section === "allocation_config" ||
      body.section === "whatsapp_config"
    ) {
      state.settings[body.section] = {
        ...state.settings[body.section],
        ...body.payload,
      } as never;
    } else {
      return jsonError("Unknown settings section", 400);
    }

    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: auth.session.user.id,
      actor_name: auth.session.user.full_name,
      action: `settings_updated_${body.section}`,
      entity_type: "application_settings",
      entity_id: body.section,
      metadata: body.payload,
      created_at: nowIso,
    });
    writeDevState(state);
    return NextResponse.json({ ok: true });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError("Supabase not configured", 500);

  if (body.section === "shopify_store") {
    const parsed = shopifyConfigSchema.safeParse(body.payload);
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid Shopify config", 400);
    await supabase
      .from("shopify_stores")
      .upsert({ ...parsed.data, is_primary: true }, { onConflict: "shop_domain" });
  } else if (body.section === "schedule") {
    const { id, is_enabled, ist_time } = body.payload as {
      id: string;
      is_enabled?: boolean;
      ist_time?: string;
    };
    await supabase.from("notification_schedules").update({ is_enabled, ist_time }).eq("id", id);
  } else if (body.section === "escalation_rule") {
    const { id, is_enabled, threshold_hours, cooldown_hours, exclude_on_hold } =
      body.payload as {
        id: string;
        is_enabled?: boolean;
        threshold_hours?: number;
        cooldown_hours?: number;
        exclude_on_hold?: boolean;
      };
    await supabase
      .from("escalation_rules")
      .update({ is_enabled, threshold_hours, cooldown_hours, exclude_on_hold })
      .eq("id", id);
  } else {
    await supabase
      .from("application_settings")
      .upsert({ key: body.section, value: body.payload, updated_by: auth.session.user.id });
  }

  return NextResponse.json({ ok: true });
}
