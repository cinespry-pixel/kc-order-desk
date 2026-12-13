import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  deleteUserMemory,
  getUserAiPreferences,
  listUserMemories,
  saveUserAiPreferences,
  upsertUserMemory,
} from "@/lib/ai/memory-store";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const [memories, preferences] = await Promise.all([
      listUserMemories(auth.session),
      getUserAiPreferences(auth.session),
    ]);
    return NextResponse.json({ memories, preferences });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load AI memory", 500);
  }
}

const memoryPostSchema = z.object({
  action: z.enum(["upsert_memory", "save_preferences"]),
  id: z.string().optional(),
  memory_key: z.string().trim().min(1).max(60).optional(),
  content: z.string().trim().min(1).max(1000).optional(),
  category: z.enum(["preference", "context", "report", "fact"]).optional(),
  preferences: z
    .object({
      memory_enabled: z.boolean().optional(),
      preferred_language: z
        .enum(["auto_match", "english", "tamil", "tanglish", "hindi", "hinglish"])
        .optional(),
      preferred_personality: z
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
      response_length: z.enum(["concise", "balanced", "detailed"]).optional(),
      tts_enabled: z.boolean().optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const parsed = memoryPostSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid memory payload", 400);
  }

  try {
    if (parsed.data.action === "save_preferences" && parsed.data.preferences) {
      const preferences = await saveUserAiPreferences(auth.session, parsed.data.preferences);
      return NextResponse.json({ preferences });
    }
    if (!parsed.data.memory_key || !parsed.data.content) {
      return jsonError("memory_key and content are required", 400);
    }
    const memory = await upsertUserMemory(auth.session, {
      id: parsed.data.id,
      memory_key: parsed.data.memory_key,
      content: parsed.data.content,
      category: parsed.data.category || "fact",
    });
    const memories = await listUserMemories(auth.session);
    return NextResponse.json({ memory, memories }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Memory update failed", 400);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Memory id is required", 400);
  try {
    await deleteUserMemory(auth.session, id);
    const memories = await listUserMemories(auth.session);
    return NextResponse.json({ ok: true, memories });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Delete failed", 400);
  }
}
