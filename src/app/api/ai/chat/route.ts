import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runLiveProjectAiChat } from "@/lib/ai/project-analyst";
import { checkRateLimit } from "@/lib/rate-limit";

const aiChatRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(3000),
  currentPath: z.string().max(200).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(12)
    .optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`live_ai:${auth.session.user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return jsonError("Live AI rate limit reached. Please wait a few seconds.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = aiChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Enter a question for KC Live AI", 400);
  }

  try {
    const result = await runLiveProjectAiChat(auth.session, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Live AI analysis failed", 500);
  }
}
