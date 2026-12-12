import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { sendWhatsAppReportOrTest } from "@/lib/data-repository";
import { checkRateLimit } from "@/lib/rate-limit";
import { whatsappSendSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(`wa_send:${auth.session.user.id}`, 15, 60_000);
  if (!rl.allowed) return jsonError("WhatsApp dispatch rate limit reached", 429);

  const body = await request.json().catch(() => null);
  const parsed = whatsappSendSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid dispatch payload", 400);
  }

  try {
    const items = await sendWhatsAppReportOrTest({
      session: auth.session,
      reportType: parsed.data.report_type,
      recipientId: parsed.data.recipient_id,
      customPhoneE164: parsed.data.custom_phone_e164,
      customMessage: parsed.data.custom_message,
      forceDryRun: parsed.data.dry_run,
    });
    return NextResponse.json({ count: items.length, items });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "WhatsApp dispatch failed", 400);
  }
}
