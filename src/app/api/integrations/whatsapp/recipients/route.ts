import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recipientUpdateSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = recipientUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid recipient update", 400);
  }

  const { id, ...updates } = parsed.data;

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const idx = state.recipients.findIndex((r) => r.id === id);
    if (idx === -1) return jsonError("Recipient not found", 404);
    state.recipients[idx] = {
      ...state.recipients[idx],
      ...updates,
      opted_in_at: updates.opted_in ? new Date().toISOString() : state.recipients[idx].opted_in_at,
    };
    writeDevState(state);
    return NextResponse.json({ recipient: state.recipients[idx] });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return jsonError("Supabase not configured", 500);
  const { data, error } = await supabase
    .from("notification_recipients")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return jsonError(error.message, 400);
  return NextResponse.json({ recipient: data });
}
