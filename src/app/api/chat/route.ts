import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listChatMessages, sendChatMessage } from "@/lib/data-repository";
import { createChatMessageSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const channel = searchParams.get("channel") || "general";
  const messages = await listChatMessages(auth.session, channel);
  return NextResponse.json({ messages });
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createChatMessageSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid message", 400);
  }

  try {
    const message = await sendChatMessage(auth.session, parsed.data);
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to send message", 400);
  }
}
