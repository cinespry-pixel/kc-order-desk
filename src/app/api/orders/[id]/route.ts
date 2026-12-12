import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { getOrderDetailForSession } from "@/lib/data-repository";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const detail = await getOrderDetailForSession(auth.session, id);
    if (!detail) return jsonError("Order not found", 404);
    return NextResponse.json(detail);
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return jsonError("You do not have access to this order", 403);
    }
    return jsonError(err instanceof Error ? err.message : "Failed to load order", 500);
  }
}
