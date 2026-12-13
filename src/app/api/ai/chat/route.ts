import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { runAdvancedAiChat } from "@/lib/ai/groq-engine";
import { checkRateLimit } from "@/lib/rate-limit";

const chatSchema = z.object({
  prompt: z.string().trim().min(1).max(6000),
  conversationId: z.string().optional(),
  isTemporary: z.boolean().optional(),
  currentPath: z.string().max(200).optional(),
  pageContextNote: z.string().max(500).optional(),
  personalityOverride: z
    .enum([
      "auto_adaptive",
      "friendly_companion",
      "professional_executive",
      "business_analyst",
      "marketing_strategist",
      "technical_expert",
      "creative_partner",
    ])
    .optional(),
  stream: z.boolean().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`live_ai:${auth.session.user.id}`, 45, 60_000);
  if (!rl.allowed) {
    return jsonError("Live AI rate limit reached. Please wait a few seconds.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Enter a question for KC Live AI", 400);
  }

  // Real Server-Sent Events (SSE) Streaming path
  if (parsed.data.stream) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (payload: Record<string, unknown>) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            // Stream closed by client abort
          }
        };

        try {
          const result = await runAdvancedAiChat(auth.session, {
            prompt: parsed.data.prompt,
            conversationId: parsed.data.conversationId,
            isTemporary: parsed.data.isTemporary,
            currentPath: parsed.data.currentPath,
            pageContextNote: parsed.data.pageContextNote,
            personalityOverride: parsed.data.personalityOverride,
            callbacks: {
              signal: request.signal,
              onActivity: (text) => sendEvent({ type: "activity", text }),
              onToolTrace: (trace) => sendEvent({ type: "tool_trace", trace }),
              onDelta: (delta) => sendEvent({ type: "delta", delta }),
            },
          });
          sendEvent({ type: "done", result });
        } catch (err) {
          sendEvent({
            type: "error",
            error: err instanceof Error ? err.message : "Live AI stream failed",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // Standard synchronous JSON response path
  try {
    const result = await runAdvancedAiChat(auth.session, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Live AI analysis failed", 500);
  }
}
