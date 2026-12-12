import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { addOrderNote } from "@/lib/data-repository";
import { createNoteSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = createNoteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid note", 400);
  }

  try {
    const note = await addOrderNote(auth.session, id, parsed.data.body, parsed.data.is_pinned);
    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save note";
    return jsonError(message, message === "Forbidden" ? 403 : 400);
  }
}
