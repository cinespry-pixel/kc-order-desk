"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Settings, ShieldCheck } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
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
  const [tab, setTab] = useState<"general" | "roles" | "branches">("general");
  const [company, setCompany] = useState(initialSettings.company_profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "roles" || t === "branches" || t === "general") setTab(t);
  }, []);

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
        eyebrow="System Configuration & Governance"
        title="General Settings"
        description="Manage K. Chinnadurai & Co. workspace defaults, RBAC roles, branch showrooms, integrations & cron jobs."
      />

      <StudioTabs<"general" | "roles" | "branches">
        layoutId="kc-settings-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "general", label: "General & Health", icon: Settings },
          { id: "roles", label: "Roles & Permissions", icon: ShieldCheck },
          { id: "branches", label: "Branch Management", icon: Building2 },
        ]}
      />

      {tab === "roles" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Role-Based Access Control Matrix"
            subtitle="Enforced server-side & in Supabase RLS policies across every module"
          />
          <div className="divide-y divide-rule">
            {[
              {
                role: "Managing Director (Siva Keerthivasan)",
                scope: "Executive read-only oversight across Orders, Analytics, Team KPIs & automated WhatsApp reports.",
              },
              {
                role: "Team Lead (Deepak)",
                scope: "Full operational, integration, API credential, billing guard, Shopify fulfillment, and staff administration.",
              },
              {
                role: "Ecommerce Manager (Kanish)",
                scope: "Orders management, marketing campaigns, creative task assignments, and team operations.",
              },
              {
                role: "Order Processing (Sasi, Nithiya, Kumutha)",
                scope: "Collective order processing bench, packing/dispatch progression, hold reasons, and WhatsApp inbox.",
              },
              {
                role: "Creative Team (Sori Muthu, Sakthi)",
                scope: "Assigned shoot/edit tasks, Content Studio, Instagram Auto DM studio, Attendance, and Team Chat.",
              },
            ].map((r) => (
              <div key={r.role} className="px-5 py-4">
                <div className="text-[14.5px] font-semibold text-ink">{r.role}</div>
                <p className="mt-1 text-[13px] text-muted">{r.scope}</p>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {tab === "branches" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="K. Chinnadurai & Co. Branch Directory"
            subtitle="Showroom & Online Storefront channels available across Marketing & Reports"
          />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {[
              { name: "Main Flagship Showroom", note: "Sarees, bridal silks & wholesale desk" },
              { name: "T. Nagar Silk Showroom", note: "Chennai showroom & bridal styling" },
              { name: "Madurai Heritage", note: "Regional silk & traditional brassware" },
              { name: "Online Shopify Store", note: "D2C web orders synced via Shopify Admin API" },
            ].map((b) => (
              <div key={b.name} className="rounded-[12px] border border-rule bg-canvas p-4">
                <div className="text-[14.5px] font-semibold text-ink">{b.name}</div>
                <p className="mt-1 text-[13px] text-muted">{b.note}</p>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {tab === "general" && (
      <>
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
      </>
      )}
    </PageTransition>
  );
}
