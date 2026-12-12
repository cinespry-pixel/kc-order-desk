import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { addContentComment } from "@/lib/data-repository";
import { createContentCommentSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = createContentCommentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid comment", 400);
  }

  try {
    const comment = await addContentComment(
      auth.session,
      id,
      parsed.data.body,
      parsed.data.reference_url
    );
    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to post comment", 400);
  }
}
