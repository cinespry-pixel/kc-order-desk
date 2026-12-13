import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  createOrGetConversation,
  listConversationMessages,
  listUserConversations,
  mutateConversation,
} from "@/lib/ai/memory-store";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const convId = searchParams.get("id");
  const search = searchParams.get("search") || undefined;
  const includeArchived = searchParams.get("archived") === "true";

  try {
    if (convId) {
      const messages = await listConversationMessages(auth.session, convId);
      if (searchParams.get("export") === "md") {
        const md = messages
          .map((m) => `### ${m.role === "user" ? auth.session.user.full_name : "KC Live AI"}\n${m.content}`)
          .join("\n\n---\n\n");
        return new NextResponse(md, {
          status: 200,
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Content-Disposition": `attachment; filename="kc-ai-chat-${convId.slice(0, 8)}.md"`,
          },
        });
      }
      return NextResponse.json({ messages });
    }
    const conversations = await listUserConversations(auth.session, {
      search,
      includeArchived,
    });
    return NextResponse.json({ conversations });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load conversations", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    is_temporary?: boolean;
  };
  try {
    const conversation = await createOrGetConversation(auth.session, body);
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create conversation", 400);
  }
}

const mutateSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["rename", "pin", "archive", "delete"]),
  title: z.string().trim().max(120).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const parsed = mutateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid conversation mutation", 400);
  }
  try {
    await mutateConversation(auth.session, parsed.data.id, parsed.data.action, parsed.data.title);
    const conversations = await listUserConversations(auth.session);
    return NextResponse.json({ ok: true, conversations });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update chat", 400);
  }
}
