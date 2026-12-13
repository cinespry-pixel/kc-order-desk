"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  FileText,
  MessageCircle,
  Plus,
  ShoppingBag,
  ShieldCheck,
} from "lucide-react";
import type {
  MarketingProviderConfig,
  MarketingTemplate,
} from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill } from "./marketing-ui";

export function WhatsAppAutomationView({
  initialTemplates,
  waProvider,
  userRole,
}: {
  initialTemplates: MarketingTemplate[];
  waProvider: MarketingProviderConfig | null;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<MarketingTemplate[]>(initialTemplates);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("marketing");
  const [language, setLanguage] = useState("en");
  const [headerText, setHeaderText] = useState("");
  const [body, setBody] = useState(
    "Vanakkam {{1}}! Fresh Kanchipuram wedding sarees have arrived at K. Chinnadurai & Co. Reply SHOP to browse."
  );
  const [footerText, setFooterText] = useState("Reply STOP to opt out");
  const [ctaLabel, setCtaLabel] = useState("Shop Collection");
  const [ctaUrl, setCtaUrl] = useState("https://kchinnadurai.in");
  const [saving, setSaving] = useState(false);

  const canCreate = userRole !== "managing_director";
  const isConnected = waProvider?.status === "connected";

  async function handleSaveTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !body.trim() || !canCreate) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "whatsapp",
          name: name.trim().toLowerCase().replace(/\s+/g, "_"),
          category,
          language,
          header_text: headerText.trim() || null,
          body: body.trim(),
          footer_text: footerText.trim() || null,
          buttons: ctaLabel.trim()
            ? [{ type: "url", label: ctaLabel.trim(), value: ctaUrl.trim() }]
            : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save template");
      setTemplates((prev) => [json.template, ...prev]);
      setName("");
      pushToast("WhatsApp template saved", {
        description: isConnected
          ? "Template queued for Meta Business approval."
          : "Saved locally as pending verification until Meta API credentials are connected.",
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save template", {
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Official Meta Cloud API"
        title="WhatsApp Automation"
        description="Approved WhatsApp Business Cloud API account diagnostics, interactive templates, commerce catalogs, and checkout recovery."
        badge={
          <StatusPill
            status={waProvider?.status || "unconfigured"}
            label={
              isConnected ? "Cloud API Connected" : "Awaiting Meta API Verification"
            }
          />
        }
        actions={
          <Link href="/marketing/settings">
            <Button variant="secondary" size="md">
              Configure Meta API
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        }
      />

      {/* Official Cloud API Policy & Account Card */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <SurfaceCard padding="md">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald" />
            <p className="text-[13px] font-semibold text-ink">Official Cloud API Only</p>
          </div>
          <p className="mt-1.5 text-[12px] text-muted">
            Zero unofficial QR/WhatsApp Web scraping. Enforces 24h customer care windows, Meta-approved templates, and opt-out compliance.
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="h-4 w-4 text-accent" />
            <p className="text-[13px] font-semibold text-ink">Meta API & Number Status</p>
          </div>
          <p className="mt-1.5 text-[12px] text-muted">
            {isConnected
              ? `Connected · Phone ID: ${String(waProvider?.config?.phone_number_id || "Verified")}`
              : "Missing Meta Phone Number ID or Access Token. Test connection in Integrations & Settings."}
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-sky" />
            <p className="text-[13px] font-semibold text-ink">Shopify Commerce Automations</p>
          </div>
          <p className="mt-1.5 text-[12px] text-muted">
            New order confirmation, COD check, fulfillment tracking, abandoned checkout recovery & back-in-stock recipes live in Journey Builder.
          </p>
        </SurfaceCard>
      </div>

      {/* Template Builder + Mobile Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="Create WhatsApp Template"
            subtitle="Configure Marketing, Utility, or Authentication templates with dynamic variables and CTAs"
          />
          <form onSubmit={handleSaveTemplate} className="space-y-3.5 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Template Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="pongal_silk_launch"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="marketing">Marketing</option>
                  <option value="utility">Utility (Order / COD)</option>
                  <option value="authentication">Authentication (OTP)</option>
                </select>
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="en">English (en)</option>
                  <option value="ta">Tamil (ta)</option>
                  <option value="hi">Hindi (hi)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">Header (Optional)</label>
              <input
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="K. Chinnadurai & Co · Silk Heritage"
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="text-[12px] font-medium text-muted">
                Message Body (use {"{{1}}"}, {"{{2}}"} for variables)
              </label>
              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Footer</label>
                <input
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">CTA Button Label</label>
                <input
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">CTA URL</label>
                <input
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
              </div>
            </div>

            {canCreate && (
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  <Plus className="h-4 w-4" />
                  {saving ? "Saving Template..." : "Save Template"}
                </Button>
              </div>
            )}
          </form>
        </SurfaceCard>

        {/* Mobile Preview Card */}
        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader
            title="Live Mobile Preview"
            subtitle="Customer rendering preview on WhatsApp"
          />
          <div className="p-5">
            <div className="mx-auto max-w-xs rounded-[18px] border border-rule bg-panel p-4">
              <div className="rounded-[12px] border border-rule bg-surface p-3.5 shadow-sm">
                {headerText && (
                  <p className="mb-1 text-[12.5px] font-semibold text-ink">{headerText}</p>
                )}
                <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink">
                  {body}
                </p>
                {footerText && (
                  <p className="mt-2 text-[11px] text-muted">{footerText}</p>
                )}
                {ctaLabel && (
                  <div className="mt-2.5 border-t border-rule pt-2 text-center text-[12px] font-semibold text-accent">
                    {ctaLabel}
                  </div>
                )}
              </div>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Template Repository */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="WhatsApp Template Repository"
          subtitle={`${templates.length} configured templates`}
        />
        {templates.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={FileText}
              title="No WhatsApp templates yet"
              description="Create your first utility or promotional Meta template above to use across Broadcast Campaigns and the Unified Inbox."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Language</th>
                  <th className="px-4 py-2.5">Meta Status</th>
                  <th className="px-4 py-2.5">Sent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {templates.map((t) => (
                  <tr key={t.id} className="hover:bg-panel/40">
                    <td className="px-4 py-2.5 font-medium text-ink">{t.name}</td>
                    <td className="px-4 py-2.5 capitalize text-muted">{t.category}</td>
                    <td className="px-4 py-2.5 uppercase text-muted">{t.language}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={t.status} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-muted">{t.sent_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
