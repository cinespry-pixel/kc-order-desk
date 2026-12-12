"use client";

import React, { useState } from "react";
import { LogIn, LogOut, Timer } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime, getIstBusinessDate } from "@/lib/timezone";
import type { AttendanceSession, Profile } from "@/lib/types";

function formatDuration(mins: number | null): string {
  if (!mins) return "Active";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function AttendanceView({
  user,
  profiles,
  initialSessions,
}: {
  user: Profile;
  profiles: Profile[];
  initialSessions: AttendanceSession[];
}) {
  const { pushToast } = useToast();
  const [sessions, setSessions] = useState(initialSessions);
  const [dateFilter, setDateFilter] = useState(getIstBusinessDate());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const openSession = sessions.find((s) => s.user_id === user.id && !s.logout_at) || null;

  async function reload(date = dateFilter) {
    const res = await fetch(`/api/attendance${date ? `?date=${date}` : ""}`);
    if (res.ok) {
      const data = (await res.json()) as { sessions: AttendanceSession[] };
      setSessions(data.sessions);
    }
  }

  async function handleClock(action: "clock_in" | "clock_out") {
    setBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note || undefined }),
      });
      if (!res.ok) throw new Error("Failed");
      setNote("");
      await reload();
      pushToast(
        action === "clock_in" ? "Login time recorded (IST)" : "Logout time recorded (IST)",
        { variant: "success" }
      );
    } catch {
      pushToast("Attendance update failed", { variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const todayIst = getIstBusinessDate();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Team &amp; Creative Hub · Asia/Kolkata (IST) Shift Ledger
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            Login &amp; Logout Time Attendance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              reload(e.target.value);
            }}
            aria-label="Filter attendance date"
            className="h-8 border border-rule-strong bg-surface px-2 font-mono text-[12px]"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Shift note (optional)…"
            className="h-8 border border-rule-strong bg-surface px-2.5 text-[12px]"
          />
          {openSession ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleClock("clock_out")}
              className="inline-flex h-8 items-center gap-1.5 bg-crimson px-3 text-[12px] font-medium text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Clock Out Now</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleClock("clock_in")}
              className="inline-flex h-8 items-center gap-1.5 bg-emerald px-3 text-[12px] font-medium text-white"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Clock In Now</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Roster Status for All 8 Teammates */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Today&apos;s Team Presence ({todayIst} IST)</div>
          <h2 className="text-[14px] font-semibold">All Teammates Status</h2>
        </div>
        <div className="grid grid-cols-1 divide-y sm:divide-x divide-rule sm:grid-cols-2 lg:grid-cols-4">
          {profiles.map((p) => {
            const latest = sessions.find((s) => s.user_id === p.id);
            const active = Boolean(latest && !latest.logout_at);
            return (
              <div key={p.id} className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold">{p.full_name}</div>
                    <div className="font-mono text-[10px] uppercase text-muted">
                      {p.job_title || p.role_id}
                    </div>
                  </div>
                  <span
                    className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      active
                        ? "border-emerald/40 bg-emerald-soft text-emerald"
                        : latest
                          ? "border-rule-strong bg-panel text-muted"
                          : "border-rule bg-canvas text-subtle"
                    }`}
                  >
                    {active ? "Online" : latest ? "Logged Out" : "Absent / Pending"}
                  </span>
                </div>
                <div className="mt-2 font-mono text-[11px] text-muted space-y-0.5">
                  <div>In: {latest ? formatIstDateTime(latest.login_at) : "—"}</div>
                  <div>Out: {latest?.logout_at ? formatIstDateTime(latest.logout_at) : "—"}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Attendance Session History Table */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5 flex items-center gap-2">
          <Timer className="h-4 w-4 text-accent" />
          <h2 className="text-[14px] font-semibold">
            Login &amp; Logout Time Ledger ({sessions.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Teammate</th>
                <th className="px-3 py-2">Date (IST)</th>
                <th className="px-3 py-2">Login Time</th>
                <th className="px-3 py-2">Logout Time</th>
                <th className="px-3 py-2 text-right">Duration</th>
                <th className="px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-panel/50">
                  <td className="ledger-cell">
                    <div className="font-medium">{s.user_name}</div>
                    <div className="font-mono text-[10px] text-muted">{s.job_title}</div>
                  </td>
                  <td className="ledger-cell font-mono text-[12px]">{s.business_date}</td>
                  <td className="ledger-cell font-mono text-[12px] text-emerald">
                    {formatIstDateTime(s.login_at)}
                  </td>
                  <td className="ledger-cell font-mono text-[12px] text-muted">
                    {s.logout_at ? formatIstDateTime(s.logout_at) : "Currently Active"}
                  </td>
                  <td className="ledger-cell text-right font-mono tabular-nums font-semibold">
                    {formatDuration(s.duration_minutes)}
                  </td>
                  <td className="ledger-cell text-[12px] text-muted">{s.notes || "—"}</td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[12px] text-muted">
                    No attendance sessions recorded for this date yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
