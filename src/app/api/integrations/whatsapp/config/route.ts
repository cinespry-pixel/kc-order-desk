import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { saveWhatsAppManualConfig } from "@/lib/data-repository";
import { whatsappManualConfigSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = whatsappManualConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid WhatsApp configuration", 400);
  }

  try {
    const config = await saveWhatsAppManualConfig(auth.session, parsed.data);
    return NextResponse.json({ config });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save WhatsApp config", 400);
  }
}
