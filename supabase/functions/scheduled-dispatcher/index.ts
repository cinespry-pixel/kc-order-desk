// Supabase Edge Function: scheduled-dispatcher
// Runs every 5 minutes via pg_cron. Uses Asia/Kolkata timezone for business dates,
// working days, carry-forward, auto-allocation, 6 scheduled WhatsApp reports, and escalations.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function getIstParts(now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  }).format(now);
  const dayMap: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return { date, time, dayOfWeek: dayMap[weekday] ?? 1 };
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret && req.headers.get("x-cron-secret") !== cronSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);
  const { date: todayIst, time: timeIst, dayOfWeek } = getIstParts();

  const { data: calRow } = await supabase
    .from("application_settings")
    .select("value")
    .eq("key", "working_calendar")
    .maybeSingle();

  const workingDays: number[] = calRow?.value?.working_days ?? [1, 2, 3, 4, 5, 6];
  const holidays: string[] = calRow?.value?.holidays ?? [];
  const isWorkingDay = workingDays.includes(dayOfWeek) && !holidays.includes(todayIst);

  if (isWorkingDay) {
    // 1. Auto-allocate eligible orders
    const { data: allocRow } = await supabase
      .from("application_settings")
      .select("value")
      .eq("key", "allocation_config")
      .maybeSingle();

    if (allocRow?.value?.auto_allocate_enabled !== false) {
      await supabase.rpc("allocate_orders_transactional", {
        p_actor_id: null,
        p_business_date: todayIst,
        p_max_batch: allocRow?.value?.max_batch_size ?? 200,
      });
    }

    // 2. Check due IST report schedules
    const { data: schedules } = await supabase
      .from("notification_schedules")
      .select("*")
      .eq("is_enabled", true);

    const { data: orders } = await supabase
      .from("orders")
      .select("*, staff:staff_members(id, daily_target, profile:profiles(full_name))")
      .eq("is_cancelled", false);

    const { data: recipients } = await supabase
      .from("notification_recipients")
      .select("*")
      .eq("is_active", true)
      .eq("opted_in", true);

    const openOrders = (orders ?? []).filter(
      (o) => o.internal_status !== "completed" && o.shopify_fulfillment_status !== "fulfilled"
    );
    const completedToday = (orders ?? []).filter(
      (o) => o.internal_status === "completed" && o.completed_at?.startsWith(todayIst)
    );

    for (const sched of schedules ?? []) {
      const schedTime = String(sched.ist_time).slice(0, 5);
      if (timeIst >= schedTime && sched.last_run_business_date !== todayIst) {
        const targetRecipients = (recipients ?? []).filter((r) =>
          sched.target_audience === "management"
            ? r.receives_management_reports
            : r.receives_staff_reminders
        );

        for (const rec of targetRecipients) {
          const text = [
            `KC ORDER DESK — ${sched.label.toUpperCase()}`,
            `Date (IST): ${todayIst}`,
            `Open Workload: ${openOrders.length}`,
            `Completed Today: ${completedToday.length}`,
          ].join("\n");

          await supabase.from("notification_queue").upsert(
            {
              idempotency_key: `${sched.schedule_key}:${todayIst}:${rec.id}`,
              recipient_id: rec.id,
              template_id: sched.template_id,
              report_type: sched.report_type,
              payload: { schedule_key: sched.schedule_key, business_date: todayIst },
              rendered_text: text,
              status: "queued",
            },
            { onConflict: "idempotency_key" }
          );
        }

        await supabase
          .from("notification_schedules")
          .update({
            last_run_at: new Date().toISOString(),
            last_run_business_date: todayIst,
            last_run_status: "queued",
          })
          .eq("id", sched.id);
      }
    }
  }

  // 3. Trigger WhatsApp dispatch worker
  await fetch(`${supabaseUrl}/functions/v1/whatsapp-dispatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-cron-secret": cronSecret ?? "",
    },
    body: JSON.stringify({ source: "scheduled-dispatcher" }),
  }).catch(() => {});

  return new Response(
    JSON.stringify({ ok: true, todayIst, timeIst, isWorkingDay }),
    { headers: { "Content-Type": "application/json" } }
  );
});
