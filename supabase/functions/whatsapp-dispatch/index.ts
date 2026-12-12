// Supabase Edge Function: whatsapp-dispatch
// Processes queued and retry-eligible failed messages via Meta WhatsApp Cloud API.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret && req.headers.get("x-cron-secret") !== cronSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const accessToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const apiVersion = Deno.env.get("WHATSAPP_API_VERSION") ?? "v21.0";
  const envDryRun = Deno.env.get("WHATSAPP_DRY_RUN") !== "false";

  const { data: waSetting } = await supabase
    .from("application_settings")
    .select("value")
    .eq("key", "whatsapp_config")
    .maybeSingle();

  const dryRun = envDryRun || Boolean(waSetting?.value?.dry_run) || !phoneNumberId || !accessToken;

  const { data: items } = await supabase
    .from("notification_queue")
    .select("*, recipient:notification_recipients(phone_e164, opted_in)")
    .in("status", ["queued", "failed"])
    .lte("next_retry_at", new Date().toISOString())
    .lt("attempts", 4)
    .limit(50);

  let processed = 0;
  for (const item of items ?? []) {
    const rec = item.recipient as { phone_e164: string; opted_in: boolean } | null;
    if (!rec?.opted_in) continue;

    processed++;
    if (dryRun) {
      await supabase
        .from("notification_queue")
        .update({
          status: "dry_run",
          attempts: item.attempts + 1,
          sent_at: new Date().toISOString(),
          meta_message_id: `wamid.dryrun.${crypto.randomUUID()}`,
        })
        .eq("id", item.id);
      continue;
    }

    const resp = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: rec.phone_e164.replace(/^\+/, ""),
          type: "text",
          text: { preview_url: false, body: item.rendered_text },
        }),
      }
    );
    const json = await resp.json();
    if (resp.ok && json.messages?.[0]?.id) {
      await supabase
        .from("notification_queue")
        .update({
          status: "sent",
          attempts: item.attempts + 1,
          sent_at: new Date().toISOString(),
          meta_message_id: json.messages[0].id,
          last_error: null,
        })
        .eq("id", item.id);
    } else {
      const nextRetry = new Date(
        Date.now() + Math.pow(2, item.attempts + 1) * 60 * 1000
      ).toISOString();
      await supabase
        .from("notification_queue")
        .update({
          status: "failed",
          attempts: item.attempts + 1,
          next_retry_at: nextRetry,
          last_error: json?.error?.message ?? `HTTP ${resp.status}`,
        })
        .eq("id", item.id);
    }
  }

  return new Response(JSON.stringify({ ok: true, processed, dryRun }), {
    headers: { "Content-Type": "application/json" },
  });
});
