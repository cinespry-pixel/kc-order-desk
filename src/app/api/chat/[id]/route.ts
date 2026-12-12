import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { deleteChatMessage, mutateChatMessage } from "@/lib/data-repository";
import { mutateChatMessageSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = mutateChatMessageSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid action", 400);
  }

  try {
    const message = await mutateChatMessage(auth.session, id, parsed.data);
    return NextResponse.json({ message });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Action failed", 403);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    await deleteChatMessage(auth.session, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Delete failed", 403);
  }
}
