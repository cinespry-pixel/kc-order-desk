"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  FileText,
  LayoutDashboard,
  Mail,
  Megaphone,
  Monitor,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import type {
  MarketingCampaign,
  MarketingProviderConfig,
  MarketingSegment,
  MarketingTemplate,
} from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  Button,
  MetricTile,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill, formatInr } from "./marketing-ui";

type EmailTab =
  | "builder"
  | "overview"
  | "campaigns"
  | "automations"
  | "templates"
  | "audience"
  | "deliverability"
  | "analytics";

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
  const [tab, setTab] = useState<EmailTab>("builder");
  const [templates, setTemplates] = useState<MarketingTemplate[]>(initialTemplates);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(initialCampaigns);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("New Kanchipuram Silk Arrivals — K. Chinnadurai & Co");
  const [htmlBody, setHtmlBody] = useState(
    `<h2 style="margin:0 0 8px;">Vanakkam {{first_name}},</h2>\n<p>Discover handloom Kanchipuram sarees woven for weddings and festivals at K. Chinnadurai & Co.</p>\n<p><a href="https://kchinnadurai.in">Explore Collection</a> · <a href="{{unsubscribe_url}}">Unsubscribe</a></p>`
  );
  const [segmentId, setSegmentId] = useState(segments[0]?.id || "");
  const [saving, setSaving] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);

  const activeProvider = emailProviders.find((p) => p.status === "connected");
  const canEdit = userRole !== "managing_director";

  async function generateAiEmailCopy() {
    setAiGenerating(true);
    try {
      const res = await fetch("/api/marketing/ai-architect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "email_copy",
          prompt: subject || "New Silk Arrivals",
          language: "en",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed");
      if (json.text) {
        setHtmlBody(
          `<h2 style="margin:0 0 8px;">Vanakkam {{first_name}},</h2>\n<p>${json.text}</p>\n<p><a href="https://kchinnadurai.in/shop">Shop Collection</a> · <a href="{{unsubscribe_url}}">Unsubscribe</a></p>`
        );
      }
      pushToast(`Draft generated via ${json.engine}`, { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setAiGenerating(false);
    }
  }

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
      setCampaigns((prev) => [json.campaign, ...prev]);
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
        eyebrow="Marketing Channels · Resend, Brevo, Amazon SES & SMTP"
        title="Email Marketing Studio"
        description="Klaviyo-class responsive email builder, automated lifecycle sequences, SPF/DKIM/DMARC deliverability, and verified click attribution."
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
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      <StudioTabs<EmailTab>
        layoutId="kc-email-studio-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "builder", label: "Email Builder", icon: Mail },
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "campaigns", label: "Campaigns", icon: Megaphone, badge: campaigns.length },
          { id: "automations", label: "Sequences", icon: Workflow },
          { id: "templates", label: "Templates", icon: FileText, badge: templates.length },
          { id: "audience", label: "Segments", icon: Users, badge: segments.length },
          { id: "deliverability", label: "Deliverability", icon: ShieldCheck },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
        ]}
      />

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile label="Email Templates" value={templates.length} tone="steel" />
          <MetricTile label="Email Campaigns" value={campaigns.length} tone="accent" />
          <MetricTile
            label="Emails Delivered"
            value={campaigns.reduce((s, c) => s + (c.delivered_count || 0), 0)}
            tone="emerald"
          />
          <MetricTile
            label="Attributed Revenue"
            value={formatInr(campaigns.reduce((s, c) => s + (c.attributed_revenue_inr || 0), 0))}
            sublabel="Verified Shopify order attribution"
            tone="amber"
          />
        </div>
      )}

      {tab === "builder" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-6">
            <SectionHeader
              title="Email Builder & Template Editor"
              subtitle="Build reusable responsive HTML templates with unsubscribe & Shopify product tokens"
              action={
                <Button
                  variant="subtle"
                  size="sm"
                  disabled={aiGenerating}
                  onClick={generateAiEmailCopy}
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  {aiGenerating ? "Drafting..." : "AI Write"}
                </Button>
              }
            />
            <form onSubmit={saveEmailTemplate} className="space-y-3.5 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[13px] font-medium text-muted">Template Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="wedding_silk_vip"
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">Target Segment</label>
                  <select
                    value={segmentId}
                    onChange={(e) => setSegmentId(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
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
                <label className="text-[13px] font-medium text-muted">Subject Line</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
                />
              </div>
              <div>
                <label className="text-[13px] font-medium text-muted">HTML Body</label>
                <textarea
                  rows={7}
                  value={htmlBody}
                  onChange={(e) => setHtmlBody(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-rule-strong bg-canvas p-3 font-mono text-[13px] text-ink"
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
                <p className="border-b border-rule pb-2 text-[13px] text-muted">
                  Subject: <strong className="text-ink">{subject}</strong>
                </p>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-ink">
                  {htmlBody.replace(/<[^>]+>/g, " ").replace(/\s+\n/g, "\n").trim()}
                </pre>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {tab === "campaigns" && (
        <SurfaceCard padding="none">
          <SectionHeader title="Email Campaigns" />
          <div className="divide-y divide-rule">
            {campaigns.length === 0 ? (
              <div className="p-6">
                <EmptyMarketingState
                  icon={Mail}
                  title="No email campaigns queued"
                  description="Draft an email campaign in Email Builder to launch a segmented send."
                />
              </div>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <div className="text-[14.5px] font-semibold text-ink">{c.name}</div>
                    <div className="text-[12.5px] text-muted">{c.subject}</div>
                  </div>
                  <StatusPill status={c.status} />
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      )}

      {tab === "automations" && (
        <SurfaceCard padding="md" className="space-y-3">
          <SectionHeader
            title="Lifecycle Email Sequences"
            subtitle="Automated emails powered by Journey Builder"
            className="-mx-5 -mt-5 mb-2"
            action={
              <Link href="/marketing/journeys">
                <Button variant="primary" size="sm">
                  Edit in Journey Builder
                </Button>
              </Link>
            }
          />
          {[
            "Welcome Series (New Silk Customers)",
            "Abandoned Checkout Recovery (30m + 24h)",
            "New CollectionVIP Preview",
            "Post-Purchase Silk Care Guide & Review",
            "30-Day Customer Win-Back Sequence",
          ].map((seq) => (
            <div
              key={seq}
              className="flex items-center justify-between rounded-[11px] border border-rule bg-canvas px-4 py-3 text-[14px] font-medium text-ink"
            >
              <span>{seq}</span>
              <Link href="/marketing/journeys" className="text-[13px] font-semibold text-accent">
                Configure Flow →
              </Link>
            </div>
          ))}
        </SurfaceCard>
      )}

      {tab === "templates" && (
        <SurfaceCard padding="none">
          <SectionHeader title="Saved Email Templates" subtitle={`${templates.length} templates`} />
          {templates.length === 0 ? (
            <div className="p-5">
              <EmptyMarketingState
                icon={Mail}
                title="No email templates yet"
                description="Save a responsive welcome, abandoned cart, or festival template in Email Builder."
              />
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {templates.map((t) => (
                <div key={t.id} className="flex items-center justify-between px-5 py-3.5 text-[14px]">
                  <div>
                    <p className="font-semibold text-ink">{t.name}</p>
                    <p className="text-[13px] text-muted">{t.subject || "No subject"}</p>
                  </div>
                  <StatusPill status={t.status} />
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {tab === "audience" && (
        <SurfaceCard padding="none">
          <SectionHeader title="Email Eligible Segments" />
          <div className="divide-y divide-rule">
            {segments.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-5 py-3.5 text-[14px]">
                <div>
                  <span className="font-semibold text-ink">{s.name}</span>
                  <p className="text-[12.5px] text-muted">{s.description}</p>
                </div>
                <span className="font-semibold tabular-nums">{s.member_count || 0}</span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {tab === "deliverability" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <SurfaceCard padding="md">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald" />
              <p className="text-[14.5px] font-semibold text-ink">SPF, DKIM &amp; DMARC</p>
            </div>
            <p className="mt-1.5 text-[13px] text-muted">
              Verify sender domain DNS records in Resend, Brevo, or Amazon SES before sending production campaigns.
            </p>
          </SurfaceCard>
          <SurfaceCard padding="md">
            <p className="text-[14.5px] font-semibold text-ink">Suppression &amp; Unsubscribe Guard</p>
            <p className="mt-1.5 text-[13px] text-muted">
              Contacts marked suppressed or missing Email Opt-In are automatically excluded by Campaign Simulator.
            </p>
          </SurfaceCard>
          <SurfaceCard padding="md">
            <p className="text-[14.5px] font-semibold text-ink">Verified vs Estimated Engagement</p>
            <p className="mt-1.5 text-[13px] text-muted">
              KC reports distinguish verified link clicks &amp; Shopify conversions from Apple MPP image-prefetch opens.
            </p>
          </SurfaceCard>
        </div>
      )}

      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MetricTile label="Verified Delivered" value={0} sublabel="Provider delivery webhooks" tone="emerald" />
          <MetricTile label="Estimated Opens" value={0} sublabel="Includes mail-privacy preloads" tone="steel" />
          <MetricTile label="Verified Orders" value={0} sublabel="Confirmed Shopify checkouts" tone="accent" />
        </div>
      )}
    </PageTransition>
  );
}
