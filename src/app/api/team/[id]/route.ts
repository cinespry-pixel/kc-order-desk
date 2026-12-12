import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { updateTeamMemberSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid update", 400);
  }
  const input = parsed.data;

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState, newUuid } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const pIdx = state.profiles.findIndex((p) => p.id === id);
    if (pIdx === -1) return jsonError("Team member not found", 404);

    if (input.action === "reset_password") {
      state.auditLogs.unshift({
        id: newUuid(),
        actor_id: auth.session.user.id,
        actor_name: auth.session.user.full_name,
        action: "password_reset_triggered",
        entity_type: "profiles",
        entity_id: id,
        metadata: { email: state.profiles[pIdx].email },
        created_at: new Date().toISOString(),
      });
      writeDevState(state);
      return NextResponse.json({
        ok: true,
        message: `Password reset initiated for ${state.profiles[pIdx].email}`,
      });
    }

    const nowIso = new Date().toISOString();
    state.profiles[pIdx] = {
      ...state.profiles[pIdx],
      full_name: input.full_name ?? state.profiles[pIdx].full_name,
      phone_e164: input.phone_e164 !== undefined ? input.phone_e164 : state.profiles[pIdx].phone_e164,
      is_active: input.is_active ?? state.profiles[pIdx].is_active,
      updated_at: nowIso,
    };

    const sIdx = state.staffMembers.findIndex((s) => s.id === id);
    if (sIdx !== -1) {
      state.staffMembers[sIdx] = {
        ...state.staffMembers[sIdx],
        daily_target: input.daily_target ?? state.staffMembers[sIdx].daily_target,
        is_available: input.is_available ?? state.staffMembers[sIdx].is_available,
        auto_allocate_enabled:
          input.auto_allocate_enabled ?? state.staffMembers[sIdx].auto_allocate_enabled,
        max_concurrent_orders:
          input.max_concurrent_orders ?? state.staffMembers[sIdx].max_concurrent_orders,
        profile: state.profiles[pIdx],
      };
    }

    state.auditLogs.unshift({
      id: newUuid(),
      actor_id: auth.session.user.id,
      actor_name: auth.session.user.full_name,
      action: "team_member_updated",
      entity_type: "profiles",
      entity_id: id,
      metadata: {
        is_active: state.profiles[pIdx].is_active,
        daily_target: input.daily_target,
        is_available: input.is_available,
      },
      created_at: nowIso,
    });

    writeDevState(state);
    return NextResponse.json({ profile: state.profiles[pIdx] });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return jsonError("Supabase service role not configured", 500);

  if (input.action === "reset_password") {
    const { data: prof } = await admin.from("profiles").select("email").eq("id", id).single();
    if (!prof?.email) return jsonError("Profile not found", 404);
    await admin.auth.admin.generateLink({ type: "recovery", email: prof.email });
    return NextResponse.json({ ok: true, message: `Password recovery link generated for ${prof.email}` });
  }

  const profileUpdates: Record<string, unknown> = {};
  if (input.full_name !== undefined) profileUpdates.full_name = input.full_name;
  if (input.phone_e164 !== undefined) profileUpdates.phone_e164 = input.phone_e164;
  if (input.is_active !== undefined) profileUpdates.is_active = input.is_active;

  if (Object.keys(profileUpdates).length > 0) {
    await admin.from("profiles").update(profileUpdates).eq("id", id);
  }

  const staffUpdates: Record<string, unknown> = {};
  if (input.daily_target !== undefined) staffUpdates.daily_target = input.daily_target;
  if (input.is_available !== undefined) staffUpdates.is_available = input.is_available;
  if (input.auto_allocate_enabled !== undefined)
    staffUpdates.auto_allocate_enabled = input.auto_allocate_enabled;
  if (input.max_concurrent_orders !== undefined)
    staffUpdates.max_concurrent_orders = input.max_concurrent_orders;

  if (Object.keys(staffUpdates).length > 0) {
    await admin.from("staff_members").update(staffUpdates).eq("id", id);
  }

  const { data: updated } = await admin.from("profiles").select("*").eq("id", id).single();
  return NextResponse.json({ profile: updated });
}
