import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listVoiceStudioData, saveVoiceAgent } from "@/lib/marketing/store";
import { voiceAgentSchema } from "@/lib/marketing/validation";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  try {
    const data = await listVoiceStudioData(auth.session);
    return NextResponse.json(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load Voice Studio", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = voiceAgentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid voice agent", 400);
  }
  try {
    const agent = await saveVoiceAgent(auth.session, {
      ...parsed.data,
      phone_number: parsed.data.phone_number || null,
    });
    return NextResponse.json({ agent }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save voice agent", 400);
  }
}
