import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createTeamTask, listTeamTasks } from "@/lib/data-repository";
import { canManageTasks } from "@/lib/rbac";
import { createTaskSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const data = await listTeamTasks(auth.session);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  if (!canManageTasks(auth.session.user.role_id)) {
    return jsonError("Only Team Lead, Ecommerce Manager, or MD can assign tasks", 403);
  }

  const body = await request.json().catch(() => null);
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid task", 400);
  }

  try {
    const task = await createTeamTask(auth.session, parsed.data);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create task", 400);
  }
}
