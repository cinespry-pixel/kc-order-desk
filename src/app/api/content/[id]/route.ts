import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { updateContentIdeaStage } from "@/lib/data-repository";
import { updateContentIdeaSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateContentIdeaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid update", 400);
  }

  try {
    const idea = await updateContentIdeaStage(auth.session, id, parsed.data);
    return NextResponse.json({ idea });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update content idea", 400);
  }
}
