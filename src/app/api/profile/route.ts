import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { profileUpdateSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid profile update", 400);
  }

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const idx = state.profiles.findIndex((p) => p.id === auth.session.user.id);
    if (idx === -1) return jsonError("Profile not found", 404);
    state.profiles[idx] = {
      ...state.profiles[idx],
      ...parsed.data,
      updated_at: new Date().toISOString(),
    };
    const sIdx = state.staffMembers.findIndex((s) => s.id === auth.session.user.id);
    if (sIdx !== -1) state.staffMembers[sIdx].profile = state.profiles[idx];
    writeDevState(state);
    return NextResponse.json({ profile: state.profiles[idx] });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError("Supabase not configured", 500);
  const { data, error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", auth.session.user.id)
    .select("*")
    .single();
  if (error) return jsonError(error.message, 400);
  return NextResponse.json({ profile: data });
}
