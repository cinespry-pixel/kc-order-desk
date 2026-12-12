import { NextResponse } from "next/server";
import { isDevFixtureMode } from "@/lib/data-repository";
import { verifyWhatsAppWebhookSignature } from "@/lib/integrations/whatsapp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  const appSecret = process.env.WHATSAPP_APP_SECRET || "";

  if (!appSecret || !verifyWhatsAppWebhookSignature(rawBody, signature, appSecret)) {
    return NextResponse.json({ error: "Invalid WhatsApp webhook signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          statuses?: Array<{ id: string; status: "sent" | "delivered" | "read" | "failed" }>;
        };
      }>;
    }>;
  };

  const statuses =
    payload.entry?.flatMap((e) =>
      e.changes?.flatMap((c) => c.value?.statuses || []) || []
    ) || [];

  if (isDevFixtureMode()) {
    const { readDevState, writeDevState, newUuid } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    for (const st of statuses) {
      const q = state.queue.find((item) => item.meta_message_id === st.id);
      if (q) {
        q.status = st.status;
      }
    }
    state.webhookEvents.unshift({
      id: newUuid(),
      provider: "whatsapp",
      external_event_id: statuses[0]?.id || null,
      topic: "messages.status",
      signature_valid: true,
      payload: { statuses },
      processed: true,
      error_message: null,
      received_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    });
    writeDevState(state);
    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    for (const st of statuses) {
      await admin
        .from("notification_queue")
        .update({ status: st.status })
        .eq("meta_message_id", st.id);
    }
  }

  return NextResponse.json({ ok: true });
}
