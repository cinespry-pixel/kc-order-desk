"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  ApplicationSettings,
  NotificationSchedule,
  ShopifyStore,
  ThemePreference,
  UserRole,
} from "@/lib/types";

export function GeneralSettingsView({
  initialSettings,
  shopifyStore,
  schedules,
  userRole,
  isDevFixture = false,
}: {
  initialSettings: ApplicationSettings;
  shopifyStore: ShopifyStore | null;
  schedules: NotificationSchedule[];
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const [company, setCompany] = useState(initialSettings.company_profile);
  const [saving, setSaving] = useState(false);

  const isLead = userRole === "team_lead";

  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "company_profile", payload: company }),
      });
      if (!res.ok) throw new Error("Save failed");
      pushToast("Organization profile updated", { variant: "success" });
    } catch {
      pushToast("Could not update settings", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />

      <PageHeader
        eyebrow="System Configuration & Health"
        title="General Settings"
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SurfaceCard padding="md">
          <form onSubmit={saveCompany} className="space-y-4">
            <div className="border-b border-rule pb-3">
              <div className="text-[12px] font-medium text-muted">Organization Identity</div>
              <h2 className="text-[15px] font-semibold">Workspace &amp; Business Date</h2>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">Company Name</label>
              <input
                disabled={!isLead}
                value={company.company_name}
                onChange={(e) => setCompany({ ...company, company_name: e.target.value })}
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Operational Timezone
                </label>
                <input
                  disabled
                  value={company.timezone}
                  className="h-9 w-full rounded-[10px] border border-rule bg-panel px-3 text-[13px] text-muted"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Base Currency
                </label>
                <input
                  disabled={!isLead}
                  value={company.currency}
                  onChange={(e) => setCompany({ ...company, currency: e.target.value })}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>
            </div>
            {isLead && (
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save Organization Settings"}
              </Button>
            )}
          </form>
        </SurfaceCard>

        <SurfaceCard padding="md" className="space-y-4">
          <div className="border-b border-rule pb-3">
            <div className="text-[12px] font-medium text-muted">Appearance</div>
            <h2 className="text-[15px] font-semibold">Theme Preferences</h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["light", "dark", "system"] as ThemePreference[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTheme(t);
                  pushToast(`Theme set to ${t}`, { variant: "info" });
                }}
                className={`h-9 rounded-[10px] border text-[12.5px] font-medium capitalize transition-colors ${
                  theme === t
                    ? "border-accent/40 bg-accent-soft text-accent font-semibold"
                    : "border-rule bg-canvas text-muted hover:text-ink"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="space-y-2 border-t border-rule pt-3 text-[13px]">
            <div className="flex justify-between">
              <span className="text-muted">Shopify Store</span>
              <Link href="/integrations/shopify" className="font-medium text-accent hover:underline">
                {shopifyStore?.shop_domain || "Configure"}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">WhatsApp Dispatch Mode</span>
              <Link href="/integrations/whatsapp" className="font-medium text-accent hover:underline">
                {initialSettings.whatsapp_config.dry_run ? "Dry-Run" : "Live"}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Active Scheduled Jobs</span>
              <Link href="/settings/automation" className="font-medium text-accent hover:underline">
                {schedules.filter((s) => s.is_enabled).length} / {schedules.length} enabled
              </Link>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Scheduled Job Monitor */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title="Scheduled Job Execution Status"
          subtitle="pg_cron & Edge Worker monitor"
        />
        <div className="divide-y divide-rule">
          {schedules.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13px]"
            >
              <div>
                <span className="font-medium text-ink">{s.label}</span>
                <span className="ml-2 text-[12px] text-muted tabular-nums">
                  ({s.ist_time.slice(0, 5)} IST)
                </span>
              </div>
              <div className="text-[12px] text-muted tabular-nums">
                Last run: {formatIstDateTime(s.last_run_at)} ·{" "}
                <span className={s.is_enabled ? "font-medium text-emerald" : "text-subtle"}>
                  {s.is_enabled ? "Enabled" : "Paused"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
