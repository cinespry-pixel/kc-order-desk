// Supabase Edge Function: whatsapp-webhook
// Handles Meta verification challenge and X-Hub-Signature-256 delivery status callbacks.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifySignature(rawBody: string, header: string | null, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `sha256=${hex}` === header;
}

Deno.serve(async (req) => {
  if (req.method === "GET") {
    const url = new URL(req.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === Deno.env.get("WHATSAPP_VERIFY_TOKEN") && challenge) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }

  const rawBody = await req.text();
  const sig = req.headers.get("x-hub-signature-256");
  const secret = Deno.env.get("WHATSAPP_APP_SECRET") ?? "";
  if (!(await verifySignature(rawBody, sig, secret))) {
    return new Response(JSON.stringify({ error: "Invalid signature" }), { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
  const payload = JSON.parse(rawBody);
  const statuses =
    payload.entry?.flatMap(
      (e: { changes?: Array<{ value?: { statuses?: Array<{ id: string; status: string }> } }> }) =>
        e.changes?.flatMap((c) => c.value?.statuses ?? []) ?? []
    ) ?? [];

  for (const st of statuses) {
    await supabase
      .from("notification_queue")
      .update({ status: st.status })
      .eq("meta_message_id", st.id);
    await supabase.from("notification_logs").insert({
      meta_message_id: st.id,
      event_status: st.status,
      raw_payload: st,
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
