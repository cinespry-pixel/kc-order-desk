"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Lock } from "lucide-react";
import type { UserRole } from "@/lib/types";

export function ReadOnlyBanner({
  userRole,
  isDevFixture = false,
}: {
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  if (userRole !== "managing_director") return null;

  async function switchToTeamLead() {
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "lead@kchinnadurai.in",
          password: "KcDesk!2026",
        }),
      });
      if (res.ok) {
        router.refresh();
        window.location.reload();
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-[12px] border border-amber/30 bg-amber-soft px-4 py-3 text-[13px] text-ink sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
        <div>
          <span className="font-semibold">Read-Only Mode (Managing Director):</span>{" "}
          <span className="text-muted">
            You can view all analytics and reports, while operational mutations are managed by the{" "}
            <strong className="text-ink">Team Lead</strong>.
          </span>
        </div>
      </div>

      {isDevFixture && (
        <button
          type="button"
          disabled={switching}
          onClick={switchToTeamLead}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-ink px-3 text-[12px] font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          <span>{switching ? "Switching…" : "Switch to Team Lead (Edit Mode)"}</span>
        </button>
      )}
    </div>
  );
}
