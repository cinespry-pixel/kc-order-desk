import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { updateOrderStatus } from "@/lib/data-repository";
import { updateOrderStatusSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateOrderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid status update", 400);
  }

  try {
    const order = await updateOrderStatus(auth.session, id, parsed.data);
    return NextResponse.json({ order });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Status update failed";
    const status = message.toLowerCase().includes("forbidden") || message.includes("assigned") ? 403 : 400;
    return jsonError(message, status);
  }
}
