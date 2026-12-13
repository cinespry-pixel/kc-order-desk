"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MessageSquareText, Plus, ShieldCheck } from "lucide-react";
import type {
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
import { EmptyMarketingState, StatusPill, formatInr } from "./marketing-ui";

function analyzeSmsClient(text: string) {
  const isUnicode = /[^\u0000-\u007F]/.test(text);
  const length = text.length;
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  const segments = length <= singleLimit ? 1 : Math.ceil(length / multiLimit);
  return {
    encoding: isUnicode ? ("UCS-2 (Tamil/Unicode)" as const) : ("GSM-7" as const),
    characters: length,
    segments,
    estimatedCostPerRecipientInr: Number((segments * 0.25).toFixed(2)),
  };
}

export function SmsMarketingView({
  initialTemplates,
  segments,
  smsProviders,
  userRole,
}: {
  initialTemplates: MarketingTemplate[];
  segments: MarketingSegment[];
  smsProviders: MarketingProviderConfig[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<MarketingTemplate[]>(initialTemplates);
  const [name, setName] = useState("");
  const [dltTemplateId, setDltTemplateId] = useState("");
  const [category, setCategory] = useState("promotional");
  const [body, setBody] = useState(
    "K. Chinnadurai & Co: வணக்கம்! Pongal Silk collection now open online & in-store. Shop: https://kchinnadurai.in"
  );
  const [segmentId, setSegmentId] = useState(segments[0]?.id || "");
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => analyzeSmsClient(body), [body]);
  const activeProvider = smsProviders.find((p) => p.status === "connected");
  const canEdit = userRole !== "managing_director";

  async function saveSmsTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !body.trim() || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "sms",
          name: name.trim(),
          category,
          language: /[^\u0000-\u007F]/.test(body) ? "ta" : "en",
          dlt_template_id: dltTemplateId.trim() || null,
          body: body.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save DLT template");
      setTemplates((prev) => [json.template, ...prev]);
      setName("");
      pushToast("SMS DLT template saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function createSmsCampaign() {
    if (!dltTemplateId.trim()) {
      pushToast("India TRAI DLT Template ID is recommended before queueing SMS campaigns", {
        variant: "info",
      });
    }
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `SMS: ${name.trim() || category.toUpperCase()}`,
          channel: "sms",
          branch: "All Branches",
          segment_id: segmentId || null,
          template_name: dltTemplateId.trim() || null,
          body: body.trim(),
          is_sandbox: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create SMS campaign");
      pushToast("SMS campaign draft added to Campaign Manager", { variant: "success" });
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
        eyebrow="Marketing Tools · MSG91, Exotel & Twilio"
        title="SMS Marketing"
        description="India DLT compliant transactional & promotional SMS, Tamil Unicode segment analyzer, and cost estimation."
        badge={
          <StatusPill
            status={activeProvider ? "connected" : "unconfigured"}
            label={activeProvider ? activeProvider.display_name : "DLT Gateway Unconfigured"}
          />
        }
        actions={
          <Link href="/marketing/settings">
            <Button variant="secondary" size="md">
              Configure DLT & Gateway
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        }
      />

      <div className="flex items-start gap-2.5 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[12px] text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
        <p>
          <strong className="text-ink">India TRAI DLT & Quiet Hours Guard:</strong> Promotional SMS respects 09:00–21:00 IST hours, DLT Principal Entity + Template ID matching, and contact opt-out rules.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="DLT Template & Tamil Unicode Composer"
            subtitle="Live GSM-7 (160/153) vs UCS-2 Unicode (70/67) segment metering"
          />
          <form onSubmit={saveSmsTemplate} className="space-y-3.5 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Template Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="pongal_sms_ta"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">DLT Template ID</label>
                <input
                  value={dltTemplateId}
                  onChange={(e) => setDltTemplateId(e.target.value)}
                  placeholder="110716..."
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="promotional">Promotional</option>
                  <option value="transactional">Transactional</option>
                  <option value="otp">OTP</option>
                </select>
              </div>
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

            <div>
              <label className="text-[12px] font-medium text-muted">
                SMS Content (Tamil Unicode supported)
              </label>
              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink"
              />
            </div>

            {canEdit && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={saving}
                  onClick={createSmsCampaign}
                >
                  Create Campaign Draft
                </Button>
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  <Plus className="h-4 w-4" />
                  Save DLT Template
                </Button>
              </div>
            )}
          </form>
        </SurfaceCard>

        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader title="Live Segment & Cost Meter" />
          <div className="space-y-3 p-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
                <p className="text-[11px] text-muted">Encoding Detected</p>
                <p className="mt-1 text-[13.5px] font-semibold text-ink">{metrics.encoding}</p>
              </div>
              <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
                <p className="text-[11px] text-muted">Characters / Segments</p>
                <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
                  {metrics.characters} chars · {metrics.segments} seg
                </p>
              </div>
            </div>
            <div className="rounded-[10px] border border-rule bg-panel/50 p-3">
              <p className="text-[11px] text-muted">Estimated Cost per Recipient</p>
              <p className="mt-1 text-[18px] font-semibold text-accent tabular-nums">
                {formatInr(metrics.estimatedCostPerRecipientInr)} ({metrics.estimatedCostPerRecipientInr.toFixed(2)} INR)
              </p>
            </div>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard padding="none">
        <SectionHeader title="DLT Template Library" subtitle={`${templates.length} templates`} />
        {templates.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={MessageSquareText}
              title="No SMS templates configured"
              description="Register your approved TRAI DLT templates above to dispatch SMS alerts cleanly."
            />
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {templates.map((t) => (
              <div key={t.id} className="flex items-center justify-between px-5 py-3 text-[13px]">
                <div>
                  <p className="font-semibold text-ink">{t.name}</p>
                  <p className="text-[12px] text-muted">
                    DLT ID: {t.dlt_template_id || "Pending DLT ID"} · {t.category}
                  </p>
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
