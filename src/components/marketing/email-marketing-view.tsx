"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Mail, Monitor, Plus, ShieldCheck, Smartphone } from "lucide-react";
import type {
  MarketingCampaign,
  MarketingProviderConfig,
  MarketingSegment,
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

export function EmailMarketingView({
  initialTemplates,
  initialCampaigns,
  segments,
  emailProviders,
  userRole,
}: {
  initialTemplates: MarketingTemplate[];
  initialCampaigns: MarketingCampaign[];
  segments: MarketingSegment[];
  emailProviders: MarketingProviderConfig[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<MarketingTemplate[]>(initialTemplates);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("New Kanchipuram Silk Arrivals — K. Chinnadurai & Co");
  const [htmlBody, setHtmlBody] = useState(
    `<h2 style="margin:0 0 8px;">Vanakkam {{first_name}},</h2>\n<p>Discover handloom Kanchipuram sarees woven for weddings and festivals at K. Chinnadurai & Co.</p>\n<p><a href="https://kchinnadurai.in">Explore Collection</a> · <a href="{{unsubscribe_url}}">Unsubscribe</a></p>`
  );
  const [segmentId, setSegmentId] = useState(segments[0]?.id || "");
  const [saving, setSaving] = useState(false);

  const activeProvider = emailProviders.find((p) => p.status === "connected");
  const canEdit = userRole !== "managing_director";

  async function saveEmailTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !htmlBody.trim() || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "email",
          name: name.trim(),
          category: "marketing",
          language: "en",
          subject: subject.trim(),
          body: htmlBody.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save email template");
      setTemplates((prev) => [json.template, ...prev]);
      setName("");
      pushToast("Responsive email template saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function createEmailCampaignDraft() {
    if (!subject.trim() || !htmlBody.trim() || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Email: ${subject.slice(0, 60)}`,
          channel: "email",
          branch: "All Branches",
          segment_id: segmentId || null,
          subject: subject.trim(),
          body: htmlBody.trim(),
          is_sandbox: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Campaign draft failed");
      pushToast("Email campaign saved to Campaign Manager (Sandbox)", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Resend, Brevo, Amazon SES & SMTP"
        title="Email Marketing"
        description="Responsive HTML campaigns, domain SPF/DKIM/DMARC readiness, verified unsubscribe lists, and Shopify revenue tracking."
        badge={
          <StatusPill
            status={activeProvider ? "connected" : "unconfigured"}
            label={activeProvider ? activeProvider.display_name : "No Email Provider Connected"}
          />
        }
        actions={
          <Link href="/marketing/settings">
            <Button variant="secondary" size="md">
              Configure Email Provider
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        }
      />

      {/* Domain Authentication Checklist */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        <SurfaceCard padding="md">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald" />
            <p className="text-[13px] font-semibold text-ink">SPF, DKIM & DMARC</p>
          </div>
          <p className="mt-1 text-[12px] text-muted">
            Verify sender domain DNS records in Resend, Brevo, or Amazon SES before sending production campaigns.
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <p className="text-[13px] font-semibold text-ink">Suppression & Unsubscribe Guard</p>
          <p className="mt-1 text-[12px] text-muted">
            Contacts marked suppressed or missing Email Opt-In are automatically excluded by Campaign Simulator.
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <p className="text-[13px] font-semibold text-ink">Verified vs Estimated Engagement</p>
          <p className="mt-1 text-[12px] text-muted">
            KC reports distinguish verified link clicks & Shopify conversions from Apple MPP image-prefetch opens.
          </p>
        </SurfaceCard>
      </div>

      {/* Email HTML Editor + Desktop/Mobile Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-6">
          <SectionHeader
            title="Email Builder & Template Editor"
            subtitle="Build reusable responsive HTML templates with unsubscribe tokens"
          />
          <form onSubmit={saveEmailTemplate} className="space-y-3 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[12px] font-medium text-muted">Template Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="wedding_silk_vip"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Target Segment</label>
                <select
                  value={segmentId}
                  onChange={(e) => setSegmentId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Subject Line</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
              />
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">HTML Body</label>
              <textarea
                rows={7}
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 font-mono text-[12px] text-ink"
              />
            </div>
            {canEdit && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={saving}
                  onClick={createEmailCampaignDraft}
                >
                  Create Campaign Draft
                </Button>
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  <Plus className="h-4 w-4" />
                  Save Template
                </Button>
              </div>
            )}
          </form>
        </SurfaceCard>

        <SurfaceCard padding="none" className="lg:col-span-6">
          <SectionHeader
            title="Live Desktop & Mobile Preview"
            action={
              <div className="flex gap-1.5">
                <Button
                  variant={previewMode === "desktop" ? "primary" : "subtle"}
                  size="sm"
                  onClick={() => setPreviewMode("desktop")}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  Desktop
                </Button>
                <Button
                  variant={previewMode === "mobile" ? "primary" : "subtle"}
                  size="sm"
                  onClick={() => setPreviewMode("mobile")}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Mobile
                </Button>
              </div>
            }
          />
          <div className="flex justify-center bg-panel/40 p-5">
            <div
              className={`rounded-[14px] border border-rule bg-surface p-5 shadow-sm transition-all ${
                previewMode === "mobile" ? "w-[320px]" : "w-full"
              }`}
            >
              <p className="border-b border-rule pb-2 text-[12px] text-muted">
                Subject: <strong className="text-ink">{subject}</strong>
              </p>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-ink">
                {htmlBody.replace(/<[^>]+>/g, " ").replace(/\s+\n/g, "\n").trim()}
              </pre>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Saved Email Templates & Campaigns */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Saved Email Templates"
          subtitle={`${templates.length} email templates · ${initialCampaigns.length} email campaigns`}
        />
        {templates.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={Mail}
              title="No email templates yet"
              description="Save a responsive welcome, abandoned cart, or festival template above."
            />
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {templates.map((t) => (
              <div key={t.id} className="flex items-center justify-between px-5 py-3 text-[13px]">
                <div>
                  <p className="font-semibold text-ink">{t.name}</p>
                  <p className="text-[12px] text-muted">{t.subject || "No subject"}</p>
                </div>
                <StatusPill status={t.status} />
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
