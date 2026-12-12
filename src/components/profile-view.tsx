"use client";

import React, { useState } from "react";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { ROLE_LABELS } from "@/lib/rbac";
import type { Profile, StaffMember, ThemePreference } from "@/lib/types";

export function ProfileView({
  initialProfile,
  staffProfile,
}: {
  initialProfile: Profile;
  staffProfile: StaffMember | null;
}) {
  const { setTheme } = useTheme();
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState(initialProfile.full_name);
  const [phone, setPhone] = useState(initialProfile.phone_e164 || "");
  const [themePref, setThemePref] = useState<ThemePreference>(initialProfile.theme_preference);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          phone_e164: phone || null,
          theme_preference: themePref,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      setTheme(themePref);
      pushToast("Profile updated", { variant: "success" });
    } catch (err) {
      pushToast("Could not update profile", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="border-b border-rule pb-3">
        <div className="editorial-label">Operator Identity &amp; Preferences</div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">User Profile</h1>
      </div>

      <form onSubmit={handleSave} className="border border-rule bg-surface p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="editorial-label block mb-1">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px]"
            />
          </div>
          <div>
            <label className="editorial-label block mb-1">Email Address</label>
            <input
              disabled
              value={initialProfile.email}
              className="h-9 w-full border border-rule bg-panel px-2.5 font-mono text-[12px] text-muted"
            />
          </div>
          <div>
            <label className="editorial-label block mb-1">WhatsApp Phone (E.164)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919840010000"
              className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[13px]"
            />
          </div>
          <div>
            <label className="editorial-label block mb-1">Theme Preference</label>
            <select
              value={themePref}
              onChange={(e) => setThemePref(e.target.value as ThemePreference)}
              className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px]"
            >
              <option value="light">Light (Archival Ledger)</option>
              <option value="dark">Dark (Carbon Ledger)</option>
              <option value="system">System Default</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-9 bg-accent px-4 text-[13px] font-medium text-accent-ink disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Profile"}
        </button>
      </form>

      <section className="border border-rule bg-surface p-5 space-y-2">
        <div className="editorial-label">Assigned Role &amp; Security Scope</div>
        <div className="text-[14px] font-semibold">
          {ROLE_LABELS[initialProfile.role_id]}
          {staffProfile ? ` · ${staffProfile.staff_code} (Target: ${staffProfile.daily_target}/day)` : ""}
        </div>
        <p className="text-[12px] text-muted">
          {initialProfile.role_id === "managing_director" &&
            "Executive read-only oversight across orders, analytics, staff productivity, and automated WhatsApp reports."}
          {initialProfile.role_id === "team_lead" &&
            "Full operational and administrative privileges: staff provisioning, order assignment, Shopify fulfillment confirmation, integrations, and schedules."}
          {initialProfile.role_id === "ecommerce_manager" &&
            "Ecommerce Manager access: full operational access across orders, task assignments, update requests, content studio, attendance, and team chat."}
          {initialProfile.role_id === "creative_staff" &&
            "Creative Team access (Video Editor / Camera Man): view & update assigned tasks, respond to update requests, collaborate on content ideas with references, log shift attendance, and use Team Chat."}
          {initialProfile.role_id === "staff" &&
            "Shared ecommerce fulfillment access: view all orders, pick up and process open orders collaboratively across Sasi, Nithiya & Kumutha, log hold reasons, and track personal daily output."}
        </p>
      </section>
    </div>
  );
}
