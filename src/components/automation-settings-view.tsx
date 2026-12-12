"use client";

import React, { useState } from "react";
import { Play } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import type {
  ApplicationSettings,
  EscalationRule,
  NotificationSchedule,
  UserRole,
} from "@/lib/types";

const WEEKDAYS = [
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
  { id: 7, label: "Sun" },
];

export function AutomationSettingsView({
  initialSchedules,
  initialRules,
  initialSettings,
  userRole,
  isDevFixture = false,
}: {
  initialSchedules: NotificationSchedule[];
  initialRules: EscalationRule[];
  initialSettings: ApplicationSettings;
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const { pushToast } = useToast();
  const [schedules, setSchedules] = useState(initialSchedules);
  const [rules, setRules] = useState(initialRules);
  const [alloc, setAlloc] = useState(initialSettings.allocation_config);
  const [calendar, setCalendar] = useState(initialSettings.working_calendar);
  const [ticking, setTicking] = useState(false);

  const isLead = userRole === "team_lead";

  async function saveSection(section: string, payload: Record<string, unknown>, label: string) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section, payload }),
    });
    if (res.ok) {
      pushToast(label, { variant: "success" });
    } else {
      pushToast("Failed to save setting", { variant: "error" });
    }
  }

  async function runTickNow() {
    setTicking(true);
    try {
      const res = await fetch("/api/cron/tick", { method: "POST" });
      const data = (await res.json()) as {
        istTime: string;
        allocatedCount: number;
        escalationsTriggered: number;
        schedulesDispatched: string[];
      };
      if (!res.ok) throw new Error("Tick failed");
      pushToast(`Operational tick completed (${data.istTime} IST)`, {
        description: `Allocated: ${data.allocatedCount} · Escalations: ${data.escalationsTriggered}`,
        variant: "success",
      });
    } catch {
      pushToast("Tick execution failed", { variant: "error" });
    } finally {
      setTicking(false);
    }
  }

  function toggleWorkingDay(dayId: number) {
    const nextDays = calendar.working_days.includes(dayId)
      ? calendar.working_days.filter((d) => d !== dayId)
      : [...calendar.working_days, dayId].sort();
    const updated = { ...calendar, working_days: nextDays };
    setCalendar(updated);
    saveSection("working_calendar", updated, "Working days updated");
  }

  return (
    <div className="space-y-5">
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Supabase Cron &amp; Edge Functions · Asia/Kolkata (IST)
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Automation Settings</h1>
        </div>
        {isLead && (
          <button
            type="button"
            disabled={ticking}
            onClick={runTickNow}
            className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{ticking ? "Running…" : "Execute Operational Tick"}</span>
          </button>
        )}
      </div>

      {/* Auto-Allocation & Working Calendar */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="border border-rule bg-surface p-4 space-y-3">
          <div className="border-b border-rule pb-2">
            <div className="editorial-label">Allocation Engine</div>
            <h2 className="text-[14px] font-semibold">Balanced Workload Rules</h2>
          </div>
          <label className="flex items-center justify-between text-[13px]">
            <span>Enable Automatic Order Allocation</span>
            <input
              type="checkbox"
              disabled={!isLead}
              checked={alloc.auto_allocate_enabled}
              onChange={(e) => {
                const next = { ...alloc, auto_allocate_enabled: e.target.checked };
                setAlloc(next);
                saveSection("allocation_config", next, "Auto-allocation toggled");
              }}
            />
          </label>
          <label className="flex items-center justify-between text-[13px]">
            <span>Carry Forward Unfinished Orders Daily</span>
            <input
              type="checkbox"
              disabled={!isLead}
              checked={alloc.carry_forward_enabled}
              onChange={(e) => {
                const next = { ...alloc, carry_forward_enabled: e.target.checked };
                setAlloc(next);
                saveSection("allocation_config", next, "Carry-forward updated");
              }}
            />
          </label>
          <label className="flex items-center justify-between text-[13px]">
            <span>Preserve Existing Incomplete Assignments</span>
            <input
              type="checkbox"
              disabled={!isLead}
              checked={alloc.preserve_incomplete_assignments}
              onChange={(e) => {
                const next = { ...alloc, preserve_incomplete_assignments: e.target.checked };
                setAlloc(next);
                saveSection("allocation_config", next, "Assignment preservation updated");
              }}
            />
          </label>
          <div className="flex items-center justify-between text-[13px]">
            <span>Max Allocation Batch Size</span>
            <input
              type="number"
              disabled={!isLead}
              value={alloc.max_batch_size}
              onChange={(e) => {
                const next = { ...alloc, max_batch_size: Number(e.target.value) };
                setAlloc(next);
              }}
              onBlur={() => saveSection("allocation_config", alloc, "Batch size updated")}
              className="h-8 w-24 border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
            />
          </div>
        </section>

        <section className="border border-rule bg-surface p-4 space-y-3">
          <div className="border-b border-rule pb-2">
            <div className="editorial-label">Working Hours &amp; Holidays (IST)</div>
            <h2 className="text-[14px] font-semibold">Operational Calendar</h2>
          </div>
          <div>
            <div className="editorial-label mb-1.5">Active Working Days</div>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((w) => {
                const active = calendar.working_days.includes(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={!isLead}
                    onClick={() => toggleWorkingDay(w.id)}
                    className={`h-8 border px-2.5 font-mono text-[11px] uppercase ${
                      active
                        ? "border-ink bg-ink text-surface"
                        : "border-rule bg-canvas text-muted"
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label block mb-1">Shift Start (IST)</label>
              <input
                type="time"
                disabled={!isLead}
                value={calendar.start_ist}
                onChange={(e) => setCalendar({ ...calendar, start_ist: e.target.value })}
                onBlur={() => saveSection("working_calendar", calendar, "Shift start saved")}
                className="h-8 w-full border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Shift End (IST)</label>
              <input
                type="time"
                disabled={!isLead}
                value={calendar.end_ist}
                onChange={(e) => setCalendar({ ...calendar, end_ist: e.target.value })}
                onBlur={() => saveSection("working_calendar", calendar, "Shift end saved")}
                className="h-8 w-full border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
              />
            </div>
          </div>
          <div>
            <label className="editorial-label block mb-1">Holiday Dates (Comma-separated YYYY-MM-DD)</label>
            <input
              disabled={!isLead}
              value={calendar.holidays.join(", ")}
              onChange={(e) =>
                setCalendar({
                  ...calendar,
                  holidays: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              onBlur={() => saveSection("working_calendar", calendar, "Holidays saved")}
              className="h-8 w-full border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
            />
          </div>
        </section>
      </div>

      {/* Scheduled Reports (Asia/Kolkata) */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Daily Automated WhatsApp Cadence (IST)</div>
          <h2 className="text-[14px] font-semibold">Notification Schedules</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Schedule</th>
                <th className="px-3 py-2">IST Time</th>
                <th className="px-3 py-2">Audience</th>
                <th className="px-3 py-2">Last Status</th>
                <th className="px-3 py-2 text-right">Enabled</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-medium">{s.label}</td>
                  <td className="ledger-cell font-mono text-[12px]">
                    <input
                      type="time"
                      disabled={!isLead}
                      value={s.ist_time.slice(0, 5)}
                      onChange={(e) => {
                        const ist_time = `${e.target.value}:00`;
                        setSchedules((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, ist_time } : x))
                        );
                        saveSection("schedule", { id: s.id, ist_time }, "Schedule time updated");
                      }}
                      className="h-7 border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
                    />
                  </td>
                  <td className="ledger-cell font-mono text-[11px] uppercase text-muted">
                    {s.target_audience}
                  </td>
                  <td className="ledger-cell font-mono text-[11px]">
                    {s.last_run_status || "Scheduled"}
                  </td>
                  <td className="ledger-cell text-right">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={s.is_enabled}
                      onChange={(e) => {
                        const is_enabled = e.target.checked;
                        setSchedules((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, is_enabled } : x))
                        );
                        saveSection("schedule", { id: s.id, is_enabled }, "Schedule toggled");
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Smart Escalation Rules */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Deterministic SLA Escalation Matrix</div>
          <h2 className="text-[14px] font-semibold">Escalation Thresholds &amp; Cooldowns</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Rule</th>
                <th className="px-3 py-2">Notify Roles</th>
                <th className="px-3 py-2">Threshold (hrs)</th>
                <th className="px-3 py-2">Cooldown (hrs)</th>
                <th className="px-3 py-2">Exclude On-Hold</th>
                <th className="px-3 py-2 text-right">Enabled</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-medium">{r.label}</td>
                  <td className="ledger-cell font-mono text-[11px] text-muted">
                    {r.notify_roles.join(", ")}
                  </td>
                  <td className="ledger-cell font-mono text-[12px] tabular-nums">
                    {r.threshold_hours}h
                  </td>
                  <td className="ledger-cell font-mono text-[12px] tabular-nums">
                    {r.cooldown_hours}h
                  </td>
                  <td className="ledger-cell">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.exclude_on_hold}
                      onChange={(e) => {
                        const exclude_on_hold = e.target.checked;
                        setRules((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, exclude_on_hold } : x))
                        );
                        saveSection(
                          "escalation_rule",
                          { id: r.id, exclude_on_hold },
                          "Hold exclusion updated"
                        );
                      }}
                    />
                  </td>
                  <td className="ledger-cell text-right">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.is_enabled}
                      onChange={(e) => {
                        const is_enabled = e.target.checked;
                        setRules((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, is_enabled } : x))
                        );
                        saveSection("escalation_rule", { id: r.id, is_enabled }, "Rule toggled");
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
