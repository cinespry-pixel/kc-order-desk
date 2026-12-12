import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  computeNextRetryIso,
  dispatchWhatsAppMessage,
  getWhatsAppServerConfig,
} from "@/lib/integrations/whatsapp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["team_lead"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const waConfig = getWhatsAppServerConfig();
  if (!waConfig) return jsonError("WhatsApp not configured", 400);

  if (auth.session.isDevFixture) {
    const { readDevState, writeDevState } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const item = state.queue.find((q) => q.id === id);
    if (!item) return jsonError("Notification queue item not found", 404);
    const rec = state.recipients.find((r) => r.id === item.recipient_id);
    if (!rec) return jsonError("Recipient not found", 404);

    const res = await dispatchWhatsAppMessage(waConfig, {
      toE164: rec.phone_e164,
      renderedText: item.rendered_text,
      forceDryRun: state.settings.whatsapp_config.dry_run,
    });

    item.attempts += 1;
    if (res.ok) {
      item.status = res.dryRun ? "dry_run" : "sent";
      item.sent_at = new Date().toISOString();
      item.meta_message_id = res.metaMessageId;
      item.last_error = null;
    } else {
      item.status = "failed";
      item.last_error = res.error || "Retry failed";
      item.next_retry_at = computeNextRetryIso(item.attempts);
    }
    writeDevState(state);
    return NextResponse.json({ item });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return jsonError("Supabase Admin not configured", 500);
  const { data: item } = await admin
    .from("notification_queue")
    .select("*, recipient:notification_recipients(phone_e164)")
    .eq("id", id)
    .single();
  if (!item) return jsonError("Queue item not found", 404);
  const phone = (item.recipient as { phone_e164: string } | null)?.phone_e164;
  if (!phone) return jsonError("Recipient phone missing", 400);

  const res = await dispatchWhatsAppMessage(waConfig, {
    toE164: phone,
    renderedText: item.rendered_text,
  });

  const { data: updated } = await admin
    .from("notification_queue")
    .update({
      attempts: item.attempts + 1,
      status: res.ok ? (res.dryRun ? "dry_run" : "sent") : "failed",
      sent_at: res.ok ? new Date().toISOString() : null,
      meta_message_id: res.metaMessageId,
      last_error: res.error || null,
      next_retry_at: res.ok ? item.next_retry_at : computeNextRetryIso(item.attempts + 1),
    })
    .eq("id", id)
    .select("*")
    .single();

  return NextResponse.json({ item: updated });
}
