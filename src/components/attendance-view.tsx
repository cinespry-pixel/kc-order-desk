"use client";

import React, { useState } from "react";
import { LogIn, LogOut, Timer } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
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
    <PageTransition>
      <PageHeader
        eyebrow="Asia/Kolkata (IST) Shift Tracking"
        title="Login & Logout Time Attendance"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                reload(e.target.value);
              }}
              aria-label="Filter attendance date"
              className="h-9 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px]"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Shift note (optional)…"
              className="h-9 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px]"
            />
            {openSession ? (
              <Button variant="danger" disabled={busy} onClick={() => handleClock("clock_out")}>
                <LogOut className="h-3.5 w-3.5" />
                <span>Clock Out Now</span>
              </Button>
            ) : (
              <Button variant="primary" disabled={busy} onClick={() => handleClock("clock_in")}>
                <LogIn className="h-3.5 w-3.5" />
                <span>Clock In Now</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Team Presence Grid */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="All Teammates Status"
          subtitle={`Today's live team presence (${todayIst} IST)`}
        />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {profiles.map((p) => {
            const latest = sessions.find((s) => s.user_id === p.id);
            const active = Boolean(latest && !latest.logout_at);
            return (
              <div
                key={p.id}
                className="rounded-[12px] border border-rule bg-canvas/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar name={p.full_name} initials={p.avatar_initials} size="sm" online={active} />
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-semibold text-ink">{p.full_name}</div>
                      <div className="truncate text-[11.5px] text-muted">
                        {p.job_title || p.role_id}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-[8px] px-2 py-0.5 text-[11px] font-medium ${
                      active
                        ? "bg-emerald-soft text-emerald"
                        : latest
                          ? "bg-panel text-muted"
                          : "bg-surface text-subtle border border-rule"
                    }`}
                  >
                    {active ? "Online" : latest ? "Logged Out" : "Pending"}
                  </span>
                </div>
                <div className="mt-3 space-y-1 border-t border-rule pt-2 text-[12px] text-muted tabular-nums">
                  <div>In: {latest ? formatIstDateTime(latest.login_at) : "—"}</div>
                  <div>Out: {latest?.logout_at ? formatIstDateTime(latest.logout_at) : "—"}</div>
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Attendance Ledger Table */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title={`Login & Logout Time Ledger (${sessions.length})`}
          action={<Timer className="h-4 w-4 text-accent" />}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                <th className="px-4 py-2.5">Teammate</th>
                <th className="px-4 py-2.5">Date (IST)</th>
                <th className="px-4 py-2.5">Login Time</th>
                <th className="px-4 py-2.5">Logout Time</th>
                <th className="px-4 py-2.5 text-right">Duration</th>
                <th className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-panel/45">
                  <td className="ledger-cell">
                    <div className="font-medium text-ink">{s.user_name}</div>
                    <div className="text-[11.5px] text-muted">{s.job_title}</div>
                  </td>
                  <td className="ledger-cell tabular-nums">{s.business_date}</td>
                  <td className="ledger-cell font-medium tabular-nums text-emerald">
                    {formatIstDateTime(s.login_at)}
                  </td>
                  <td className="ledger-cell tabular-nums text-muted">
                    {s.logout_at ? formatIstDateTime(s.logout_at) : "Currently Active"}
                  </td>
                  <td className="ledger-cell text-right font-semibold tabular-nums">
                    {formatDuration(s.duration_minutes)}
                  </td>
                  <td className="ledger-cell text-muted">{s.notes || "—"}</td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-muted">
                    No attendance sessions recorded for this date yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
