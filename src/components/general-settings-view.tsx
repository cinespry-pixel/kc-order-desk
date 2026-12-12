"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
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
    <div className="space-y-5">
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />
      <div className="border-b border-rule pb-3">
        <div className="editorial-label">System Configuration &amp; Health</div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">General Settings</h1>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={saveCompany} className="border border-rule bg-surface p-4 space-y-3">
          <div className="border-b border-rule pb-2">
            <div className="editorial-label">Organization Identity</div>
            <h2 className="text-[14px] font-semibold">Workspace &amp; Business Date</h2>
          </div>
          <div>
            <label className="editorial-label block mb-1">Company Name</label>
            <input
              disabled={!isLead}
              value={company.company_name}
              onChange={(e) => setCompany({ ...company, company_name: e.target.value })}
              className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px] disabled:opacity-60"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label block mb-1">Operational Timezone</label>
              <input
                disabled
                value={company.timezone}
                className="h-9 w-full border border-rule bg-panel px-2.5 font-mono text-[12px] text-muted"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Base Currency</label>
              <input
                disabled={!isLead}
                value={company.currency}
                onChange={(e) => setCompany({ ...company, currency: e.target.value })}
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px]"
              />
            </div>
          </div>
          {isLead && (
            <button
              type="submit"
              disabled={saving}
              className="h-8 bg-ink px-4 text-[12px] font-medium text-surface"
            >
              {saving ? "Saving…" : "Save Organization Settings"}
            </button>
          )}
        </form>

        <section className="border border-rule bg-surface p-4 space-y-3">
          <div className="border-b border-rule pb-2">
            <div className="editorial-label">Appearance</div>
            <h2 className="text-[14px] font-semibold">Theme Preferences</h2>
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
                className={`h-9 border font-mono text-[11px] uppercase ${
                  theme === t
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-rule bg-canvas text-muted hover:text-ink"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="border-t border-rule pt-3 space-y-1.5 text-[12px]">
            <div className="flex justify-between">
              <span className="text-muted">Shopify Store</span>
              <Link href="/integrations/shopify" className="font-mono text-accent hover:underline">
                {shopifyStore?.shop_domain || "Configure"}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">WhatsApp Dispatch Mode</span>
              <Link href="/integrations/whatsapp" className="font-mono text-accent hover:underline">
                {initialSettings.whatsapp_config.dry_run ? "Dry-Run" : "Live"}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Active Scheduled Jobs</span>
              <Link href="/settings/automation" className="font-mono text-accent hover:underline">
                {schedules.filter((s) => s.is_enabled).length} / {schedules.length} enabled
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Scheduled Job Monitor */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">pg_cron &amp; Edge Worker Monitor</div>
          <h2 className="text-[14px] font-semibold">Scheduled Job Execution Status</h2>
        </div>
        <div className="divide-y divide-rule">
          {schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12px]">
              <div>
                <span className="font-medium">{s.label}</span>
                <span className="ml-2 font-mono text-[11px] text-muted">
                  ({s.ist_time.slice(0, 5)} IST)
                </span>
              </div>
              <div className="font-mono text-[11px] text-muted">
                Last run: {formatIstDateTime(s.last_run_at)} ·{" "}
                <span className={s.is_enabled ? "text-emerald" : "text-subtle"}>
                  {s.is_enabled ? "Enabled" : "Paused"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
