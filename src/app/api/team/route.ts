import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listTeamProfiles } from "@/lib/data-repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createTeamMemberSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const data = await listTeamProfiles(auth.session);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid member details", 400);
  }

  const input = parsed.data;
  const initials = input.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    if (state.profiles.some((p) => p.email.toLowerCase() === input.email.toLowerCase())) {
      return jsonError("An account with this email already exists", 409);
    }
    const id = newUuid();
    const nowIso = new Date().toISOString();
    const profile = {
      id,
      role_id: input.role_id,
      full_name: input.full_name,
      job_title: input.job_title || input.role_id.replace(/_/g, " "),
      email: input.email,
      phone_e164: input.phone_e164 ?? null,
      avatar_initials: initials || "KC",
      is_active: true,
      theme_preference: "light" as const,
      last_seen_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.profiles.push(profile);
    state.passwords[input.email] = input.password || "KcDesk!2026";
    if (input.role_id === "staff") {
      state.staffMembers.push({
        id,
        staff_code: `STF-0${state.staffMembers.length + 1}`,
        daily_target: input.daily_target,
        is_available: true,
        auto_allocate_enabled: true,
        max_concurrent_orders: 45,
        shift_start_ist: "09:00:00",
        shift_end_ist: "18:30:00",
        profile,
      });
    }
    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: auth.session.user.id,
      actor_name: auth.session.user.full_name,
      action: "team_member_provisioned",
      entity_type: "profiles",
      entity_id: id,
      metadata: { email: input.email, role: input.role_id },
      created_at: nowIso,
    });
    writeDevState(state);
    return NextResponse.json({ profile }, { status: 201 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return jsonError("Supabase service role not configured", 500);

  const { data: createdUser, error: authErr } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password || `Kc_${crypto.randomUUID().slice(0, 12)}!`,
    email_confirm: true,
  });
  if (authErr || !createdUser.user) {
    return jsonError(authErr?.message || "Failed to provision auth user", 400);
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: createdUser.user.id,
      role_id: input.role_id,
      full_name: input.full_name,
      email: input.email,
      phone_e164: input.phone_e164 ?? null,
      avatar_initials: initials || "KC",
      is_active: true,
    })
    .select("*")
    .single();
  if (profErr) return jsonError(profErr.message, 400);

  if (input.role_id === "staff") {
    const { count } = await admin.from("staff_members").select("*", { count: "exact", head: true });
    await admin.from("staff_members").insert({
      id: createdUser.user.id,
      staff_code: `STF-0${(count || 0) + 1}`,
      daily_target: input.daily_target,
    });
  }

  return NextResponse.json({ profile }, { status: 201 });
}
