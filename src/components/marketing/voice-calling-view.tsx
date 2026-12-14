"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  History,
  LayoutDashboard,
  Megaphone,
  PhoneCall,
  Plus,
  Settings,
  ShieldCheck,
} from "lucide-react";
import type {
  MarketingLanguage,
  MarketingProviderConfig,
  VoiceAgent,
  VoiceCallRecord,
} from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  Button,
  CapabilityBadge,
  MetricTile,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill, formatInr, formatIstShort } from "./marketing-ui";

type VoiceTab =
  | "agents"
  | "overview"
  | "numbers"
  | "campaigns"
  | "live"
  | "history"
  | "knowledge"
  | "analytics"
  | "settings";

export function VoiceCallingView({
  initialAgents,
  initialCalls,
  voiceProviders,
  userRole,
}: {
  initialAgents: VoiceAgent[];
  initialCalls: VoiceCallRecord[];
  voiceProviders: MarketingProviderConfig[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<VoiceTab>("agents");
  const [agents, setAgents] = useState<VoiceAgent[]>(initialAgents);
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [telephonyProvider, setTelephonyProvider] = useState("exotel");
  const [sttProvider, setSttProvider] = useState("sarvam");
  const [ttsProvider, setTtsProvider] = useState("sarvam");
  const [llmProvider, setLlmProvider] = useState("gemini");
  const [language, setLanguage] = useState<MarketingLanguage>("ta");
  const [disclosureText, setDisclosureText] = useState(
    "Vanakkam, this is an automated AI voice assistant calling from K. Chinnadurai & Co with your permission."
  );
  const [systemPrompt, setSystemPrompt] = useState(
    "Confirm Shopify COD orders politely in Tamil or English, answer silk saree delivery ETA questions, and transfer complex requests to a human agent."
  );
  const [bargeIn, setBargeIn] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManage = userRole === "team_lead";
  const connectedCount = voiceProviders.filter((p) => p.status === "connected").length;

  async function saveAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !canManage) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone_number: phoneNumber.trim() || null,
          telephony_provider: telephonyProvider,
          stt_provider: sttProvider,
          tts_provider: ttsProvider,
          llm_provider: llmProvider,
          language,
          disclosure_text: disclosureText.trim(),
          system_prompt: systemPrompt.trim(),
          barge_in_enabled: bargeIn,
          record_consent_required: true,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save AI voice agent");
      setAgents((prev) => [json.agent, ...prev]);
      setName("");
      pushToast("AI Voice Agent saved", { variant: "success" });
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
        eyebrow="Marketing Channels · Exotel, Vobiz, Sarvam AI & ElevenLabs"
        title="AI Voice Calling Studio"
        description="Configure Tamil, English, Hindi & Tanglish AI voice agents for COD confirmation, delivery follow-ups, and inbound inquiries."
        badge={
          <StatusPill
            status={connectedCount > 0 ? "connected" : "unconfigured"}
            label={`${connectedCount} Voice Stack Connected`}
          />
        }
        actions={
          <Link href="/marketing/settings">
            <Button variant="secondary" size="md">
              Configure Telephony &amp; TTS
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      <StudioTabs<VoiceTab>
        layoutId="kc-voice-studio-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "agents", label: "AI Agents", icon: PhoneCall, badge: agents.length },
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "numbers", label: "Phone Numbers", icon: PhoneCall },
          { id: "campaigns", label: "Call Campaigns", icon: Megaphone },
          { id: "live", label: "Live Monitor", icon: Activity },
          { id: "history", label: "Call History", icon: History, badge: initialCalls.length },
          { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
          { id: "settings", label: "Settings", icon: Settings },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[13px] text-muted">
        <div className="flex items-start gap-2.5 flex-1">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
          <p>
            <strong className="text-ink">Mandatory AI Disclosure, DND &amp; Streaming Infrastructure:</strong> Every voice agent announces its AI identity, enforces 09:00–21:00 IST calling hours &amp; DND lists, and pairs with persistent WebSocket / LiveKit media streaming workers (not short-lived serverless handlers).
          </p>
        </div>
        <CapabilityBadge state="requires_infrastructure" />
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile label="Voice Agents" value={agents.length} tone="accent" />
          <MetricTile label="Total Calls" value={initialCalls.length} tone="steel" />
          <MetricTile
            label="Completed Calls"
            value={initialCalls.filter((c) => c.status === "completed").length}
            tone="emerald"
          />
          <MetricTile
            label="Voice Spend"
            value={formatInr(initialCalls.reduce((s, c) => s + (c.cost_inr || 0), 0))}
            tone="amber"
          />
        </div>
      )}

      {tab === "agents" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-7">
            <SectionHeader
              title="Create AI Voice Agent"
              subtitle={
                canManage
                  ? "Configure Telephony + STT + TTS + Gemini LLM stack"
                  : "Read-only — Team Lead permission required to provision agents"
              }
            />
            <form onSubmit={saveAgent} className="space-y-3.5 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[13px] font-medium text-muted">Agent Name</label>
                  <input
                    required
                    disabled={!canManage}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Kaveri COD Concierge (Tamil)"
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">Assigned Virtual Number</label>
                  <input
                    disabled={!canManage}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+914440001234"
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label className="text-[13px] font-medium text-muted">Telephony</label>
                  <select
                    disabled={!canManage}
                    value={telephonyProvider}
                    onChange={(e) => setTelephonyProvider(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2 text-[13.5px] text-ink"
                  >
                    <option value="exotel">Exotel</option>
                    <option value="vobiz">Vobiz</option>
                    <option value="twilio">Twilio</option>
                  </select>
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">STT</label>
                  <select
                    disabled={!canManage}
                    value={sttProvider}
                    onChange={(e) => setSttProvider(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2 text-[13.5px] text-ink"
                  >
                    <option value="sarvam">Sarvam AI</option>
                    <option value="deepgram">Deepgram</option>
                  </select>
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">TTS</label>
                  <select
                    disabled={!canManage}
                    value={ttsProvider}
                    onChange={(e) => setTtsProvider(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2 text-[13.5px] text-ink"
                  >
                    <option value="sarvam">Sarvam (Bulbul)</option>
                    <option value="elevenlabs">ElevenLabs</option>
                  </select>
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">Language</label>
                  <select
                    disabled={!canManage}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as MarketingLanguage)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2 text-[13.5px] text-ink"
                  >
                    <option value="ta">Tamil</option>
                    <option value="tanglish">Tanglish</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">LLM Engine</label>
                  <select
                    disabled={!canManage}
                    value={llmProvider}
                    onChange={(e) => setLlmProvider(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2 text-[13.5px] text-ink"
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[13px] font-medium text-muted">
                  Mandatory AI Opening Disclosure
                </label>
                <input
                  disabled={!canManage}
                  value={disclosureText}
                  onChange={(e) => setDisclosureText(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13.5px] text-ink"
                />
              </div>

              <div>
                <label className="text-[13px] font-medium text-muted">Agent Instructions</label>
                <textarea
                  rows={3}
                  disabled={!canManage}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px] text-ink"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[13.5px] text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={bargeIn}
                    onChange={(e) => setBargeIn(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Enable Customer Interruption / Barge-in &amp; Human Transfer
                </label>
                {canManage && (
                  <Button type="submit" variant="primary" size="md" disabled={saving}>
                    <Plus className="h-4 w-4" />
                    Save Voice Agent
                  </Button>
                )}
              </div>
            </form>
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-5">
            <SectionHeader title="Configured Agents" subtitle={`${agents.length} voice agents`} />
            {agents.length === 0 ? (
              <div className="p-5">
                <EmptyMarketingState
                  icon={PhoneCall}
                  title="No AI voice agents configured"
                  description="Create an agent and connect Exotel/Vobiz + Sarvam/ElevenLabs credentials in Integration Settings."
                />
              </div>
            ) : (
              <div className="divide-y divide-rule">
                {agents.map((a) => (
                  <div key={a.id} className="space-y-1 px-5 py-3.5 text-[13.5px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">{a.name}</span>
                      <StatusPill status={a.is_active ? "active" : "paused"} />
                    </div>
                    <p className="text-muted">
                      {a.telephony_provider.toUpperCase()} · {a.stt_provider} / {a.tts_provider} ·{" "}
                      {a.language.toUpperCase()}
                    </p>
                    <p className="text-[12px] text-subtle">
                      Number: {a.phone_number || "Unassigned"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {(tab === "history" || tab === "live" || tab === "agents") && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Call Monitor, Transcripts & Outcome Log"
            subtitle={`${initialCalls.length} recorded calls`}
          />
          {initialCalls.length === 0 ? (
            <div className="p-5">
              <EmptyMarketingState
                icon={PhoneCall}
                title="No voice calls recorded yet"
                description="Inbound and permitted outbound COD verification calls stream call state, transcription, latency, and cost-per-minute here once your telephony WebSocket worker is connected."
              />
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {initialCalls.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-5 py-3.5 text-[13.5px]">
                  <div>
                    <p className="font-semibold text-ink">
                      {c.contact_name || "Customer"} · {c.call_purpose}
                    </p>
                    <p className="text-muted">
                      {c.duration_seconds}s · {formatInr(c.cost_inr)} · {formatIstShort(c.created_at)}
                    </p>
                  </div>
                  <StatusPill status={c.status} />
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {tab === "numbers" && (
        <SurfaceCard padding="md">
          <div className="text-[15px] font-semibold text-ink">Virtual DID Numbers</div>
          <p className="mt-1 text-[13.5px] text-muted">
            Assigned numbers: {agents.map((a) => a.phone_number).filter(Boolean).join(", ") || "None assigned yet"}.
          </p>
        </SurfaceCard>
      )}

      {tab === "campaigns" && (
        <SurfaceCard padding="md" className="space-y-3">
          <div className="text-[15px] font-semibold text-ink">Permitted Outbound Call Purposes</div>
          <p className="text-[13.5px] text-muted">
            Supports COD order confirmation, requested callbacks, delivery follow-ups, and post-purchase feedback while enforcing max call attempts and DND opt-outs.
          </p>
        </SurfaceCard>
      )}

      {tab === "knowledge" && (
        <SurfaceCard padding="md" className="space-y-3">
          <div className="text-[15px] font-semibold text-ink">Voice Knowledge &amp; Pronunciation</div>
          <p className="text-[13.5px] text-muted">
            Voice agents share your approved KC Knowledge Studio collections and synced Shopify catalog.
          </p>
          <Link href="/ai-studio?tab=knowledge">
            <Button variant="secondary" size="sm">
              Open Knowledge Studio
            </Button>
          </Link>
        </SurfaceCard>
      )}

      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MetricTile label="Avg Call Duration" value="0s" tone="steel" />
          <MetricTile label="Total Calls Completed" value={initialCalls.filter((c) => c.status === "completed").length} tone="emerald" />
          <MetricTile label="Cumulative Voice Spend" value={formatInr(0)} tone="accent" />
        </div>
      )}

      {tab === "settings" && (
        <SurfaceCard padding="md">
          <Link href="/marketing/settings">
            <Button variant="primary" size="md">
              Configure Exotel / Vobiz / Sarvam AI Credentials
            </Button>
          </Link>
        </SurfaceCard>
      )}
    </PageTransition>
  );
}
