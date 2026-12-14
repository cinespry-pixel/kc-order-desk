"use client";

import React, { useState } from "react";
import {
  type DisplayDensity,
  type FontScaleOption,
  type WorkspaceId,
  useDisplayPreferences,
} from "@/components/display-preferences-provider";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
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
  const {
    density,
    setDensity,
    fontScale,
    setFontScale,
    defaultWorkspace,
    setDefaultWorkspace,
    favorites,
  } = useDisplayPreferences();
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
    <PageTransition className="max-w-3xl">
      <PageHeader
        eyebrow="Identity & Workspace Preferences"
        title="User Profile"
      />

      <SurfaceCard padding="md">
        <div className="mb-5 flex items-center gap-3.5 border-b border-rule pb-4">
          <UserAvatar
            name={fullName}
            initials={initialProfile.avatar_initials}
            size="lg"
            accent
          />
          <div>
            <div className="text-[16px] font-semibold text-ink">{fullName}</div>
            <div className="text-[12.5px] text-muted">{initialProfile.email}</div>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">Email Address</label>
              <input
                disabled
                value={initialProfile.email}
                className="h-9 w-full rounded-[10px] border border-rule bg-panel px-3 text-[13px] text-muted"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">
                WhatsApp Phone (E.164)
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919840010000"
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">
                Theme Preference
              </label>
              <select
                value={themePref}
                onChange={(e) => setThemePref(e.target.value as ThemePreference)}
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
              >
                <option value="light">Light (Warm Studio)</option>
                <option value="dark">Dark (Charcoal Studio)</option>
                <option value="system">System Default</option>
              </select>
            </div>
          </div>

          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save Profile"}
          </Button>
        </form>
      </SurfaceCard>

      <SurfaceCard padding="md" className="space-y-4">
        <div>
          <h2 className="text-[18px] font-semibold text-ink">
            Display &amp; Workspace Personalization
          </h2>
          <p className="mt-0.5 text-[13.5px] text-muted">
            Configure comfortable daily reading typography, spacing density, and landing workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-ink">
              Display Density
            </label>
            <select
              value={density}
              onChange={(e) => {
                setDensity(e.target.value as DisplayDensity);
                pushToast("Display density updated", { variant: "success" });
              }}
              className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
            >
              <option value="compact">Compact (High Density)</option>
              <option value="comfortable">Comfortable (Default)</option>
              <option value="spacious">Spacious (Relaxed)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-ink">
              Interface Font Scale
            </label>
            <select
              value={String(fontScale)}
              onChange={(e) => {
                setFontScale(Number(e.target.value) as FontScaleOption);
                pushToast("Interface font scale updated", { variant: "success" });
              }}
              className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
            >
              <option value="0.92">92% · Dense</option>
              <option value="1">100% · Standard (15–16px)</option>
              <option value="1.08">108% · Large</option>
              <option value="1.15">115% · Extra Readable</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-ink">
              Default Workspace
            </label>
            <select
              value={defaultWorkspace}
              onChange={(e) => {
                setDefaultWorkspace(e.target.value as WorkspaceId);
                pushToast("Default workspace updated", { variant: "success" });
              }}
              className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
            >
              <option value="home">Home</option>
              <option value="order_desk">Order Desk</option>
              <option value="marketing">Marketing</option>
              <option value="team_creative">Team &amp; Creative</option>
              <option value="ai_intelligence">AI &amp; Intelligence</option>
              <option value="reports">Reports</option>
              <option value="settings">Settings</option>
            </select>
          </div>
        </div>

        <p className="text-[12.5px] text-muted">
          Pinned favorites ({favorites.length}): {favorites.join(", ") || "None"}
        </p>
      </SurfaceCard>

      <SurfaceCard padding="md" className="space-y-2">
        <div className="text-[12px] font-medium text-muted">Role &amp; Access Scope</div>
        <div className="text-[15px] font-semibold text-ink">
          {ROLE_LABELS[initialProfile.role_id]}
          {staffProfile
            ? ` · ${staffProfile.staff_code} (Target: ${staffProfile.daily_target}/day)`
            : ""}
        </div>
        <p className="text-[13px] leading-relaxed text-muted">
          {initialProfile.role_id === "managing_director" &&
            "Executive read-only oversight across orders, analytics, staff productivity, and automated WhatsApp reports."}
          {initialProfile.role_id === "team_lead" &&
            "Full operational and administrative privileges: team provisioning, Shopify fulfillment confirmation, integrations, and automation schedules."}
          {initialProfile.role_id === "ecommerce_manager" &&
            "Ecommerce Manager access: full operational visibility across orders, task assignments, update requests, content studio, attendance, and team chat."}
          {initialProfile.role_id === "creative_staff" &&
            "Creative Team access (Video Editor / Camera Man): manage assigned tasks, respond to update requests, collaborate on content ideas, log shift attendance, and use Team Chat."}
          {initialProfile.role_id === "staff" &&
            "Shared ecommerce fulfillment access: process open orders collaboratively across Sasi, Nithiya & Kumutha, log hold reasons, and track team progress."}
        </p>
      </SurfaceCard>
    </PageTransition>
  );
}
