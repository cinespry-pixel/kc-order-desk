import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { createContentIdea, listContentStudio } from "@/lib/data-repository";
import { createContentIdeaSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const data = await listContentStudio(auth.session);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createContentIdeaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid content idea", 400);
  }

  try {
    const idea = await createContentIdea(auth.session, parsed.data);
    return NextResponse.json({ idea }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save content idea", 400);
  }
}
