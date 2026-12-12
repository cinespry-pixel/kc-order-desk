import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { updateTeamTaskAction } from "@/lib/data-repository";
import { canManageTasks } from "@/lib/rbac";
import { updateTaskSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid task update", 400);
  }

  if (parsed.data.action === "ask_update" && !canManageTasks(auth.session.user.role_id)) {
    return jsonError("Only managers can request task updates", 403);
  }

  try {
    const task = await updateTeamTaskAction(auth.session, id, parsed.data);
    return NextResponse.json({ task });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Task update failed", 400);
  }
}
