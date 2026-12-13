"use client";

import React, { useState } from "react";
import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import type { AiTrainingModule, KcAiTrainingProfile } from "@/lib/ai/training";
import type { MarketingProviderConfig } from "@/lib/marketing/types";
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
import { StatusPill } from "@/components/marketing/marketing-ui";

export function AiStudioView({
  initialProfile,
  initialAiProviders,
  userRole,
}: {
  initialProfile: KcAiTrainingProfile;
  initialAiProviders: MarketingProviderConfig[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [profile, setProfile] = useState<KcAiTrainingProfile>(initialProfile);
  const [aiProviders, setAiProviders] =
    useState<MarketingProviderConfig[]>(initialAiProviders);

  // API Key Paste Box
  const [selectedProvider, setSelectedProvider] = useState<
    "google_gemini" | "groq_ai" | "openai_ai"
  >("google_gemini");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [modelInput, setModelInput] = useState("gemini-2.5-flash");
  const [savingKey, setSavingKey] = useState(false);

  // New Custom Training Rule
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleCat, setNewRuleCat] =
    useState<AiTrainingModule["category"]>("custom");
  const [newRuleContent, setNewRuleContent] = useState("");
  const [savingTraining, setSavingTraining] = useState(false);

  // Live Sandbox Tester
  const [testPrompt, setTestPrompt] = useState(
    "Give me a full executive report of KC Workspace performance and order summary."
  );
  const [testResult, setTestResult] = useState<{
    reply: string;
    engine: string;
  } | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  const canManage =
    userRole === "team_lead" || userRole === "ecommerce_manager";

  function handleSelectProvider(key: "google_gemini" | "groq_ai" | "openai_ai") {
    setSelectedProvider(key);
    setApiKeyInput("");
    if (key === "google_gemini") setModelInput("gemini-2.5-flash");
    else if (key === "groq_ai") setModelInput("llama-3.3-70b-versatile");
    else setModelInput("gpt-4o-mini");
  }

  async function saveApiKey(verifyLive: boolean) {
    if (!canManage || !apiKeyInput.trim()) {
      pushToast("Paste a valid API key first", { variant: "error" });
      return;
    }
    setSavingKey(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_ai_key",
          provider_key: selectedProvider,
          api_key: apiKeyInput.trim(),
          model: modelInput.trim(),
          verify_live: verifyLive,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save AI key");
      if (Array.isArray(json.aiProviders)) {
        setAiProviders(json.aiProviders);
      }
      setApiKeyInput("");
      pushToast(json.message || "AI API Key saved cleanly", {
        variant: json.ok === false ? "error" : "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save key", {
        variant: "error",
      });
    } finally {
      setSavingKey(false);
    }
  }

  async function saveTraining(nextProfile = profile) {
    if (!canManage) return;
    setSavingTraining(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_training",
          preferred_provider: nextProfile.preferred_provider,
          brand_persona: nextProfile.brand_persona,
          response_language_mode: nextProfile.response_language_mode,
          report_focus: nextProfile.report_focus,
          modules: nextProfile.modules,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save training");
      setProfile(json.profile);
      pushToast(json.message || "KC AI Training settings saved", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", {
        variant: "error",
      });
    } finally {
      setSavingTraining(false);
    }
  }

  async function resetDefaults() {
    if (!canManage) return;
    setSavingTraining(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_defaults" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reset failed");
      setProfile(json.profile);
      pushToast("Reset to pre-trained KC Workspace knowledge", {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Reset failed", {
        variant: "error",
      });
    } finally {
      setSavingTraining(false);
    }
  }

  function addCustomRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newRuleTitle.trim() || !newRuleContent.trim() || !canManage) return;
    const rule: AiTrainingModule = {
      id: `custom-${Date.now()}`,
      title: newRuleTitle.trim(),
      category: newRuleCat,
      content: newRuleContent.trim(),
      enabled: true,
      is_builtin: false,
      updated_at: new Date().toISOString(),
    };
    const next = { ...profile, modules: [rule, ...profile.modules] };
    setProfile(next);
    setNewRuleTitle("");
    setNewRuleContent("");
    void saveTraining(next);
  }

  async function runLiveTest() {
    if (!testPrompt.trim()) return;
    setTestingAi(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: testPrompt.trim(),
          currentPath: "/ai-studio",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Test failed");
      setTestResult({ reply: json.reply, engine: json.engine });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "AI test failed", {
        variant: "error",
      });
    } finally {
      setTestingAi(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="AI & Intelligence · Dedicated Key Setup & Project Training"
        title="AI API Keys & Training Studio"
        description="Paste your free Gemini or Groq API key in one place and train the KC Live AI Analyst with exact K. Chinnadurai & Co. business workflows."
      />

      {/* SECTION 1 — PASTE API KEY (DIRECT ONE-STEP SETUP) */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="1. Connect Free or Paid AI API Key"
          subtitle="No hunting through settings — paste your free Google Gemini key (aistudio.google.com) or Groq Cloud key (console.groq.com) right here"
        />

        <div className="space-y-4 p-5">
          {/* Provider Status Tiles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                {
                  key: "google_gemini",
                  title: "Google Gemini 2.5 Flash",
                  badge: "Recommended · Free Tier",
                  hint: "Get free key at aistudio.google.com (no card required)",
                },
                {
                  key: "groq_ai",
                  title: "Groq Cloud Llama 3.3 70B",
                  badge: "Fast Free Backup",
                  hint: "Get free key at console.groq.com (sub-second replies)",
                },
                {
                  key: "openai_ai",
                  title: "OpenAI GPT-4o Mini",
                  badge: "Optional Paid API",
                  hint: "Paid key from platform.openai.com",
                },
              ] as const
            ).map((item) => {
              const found = aiProviders.find((p) => p.provider_key === item.key);
              const selected = selectedProvider === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectProvider(item.key)}
                  className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-accent bg-accent-soft/50"
                      : "border-rule bg-panel/30 hover:border-rule-strong"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-ink">{item.title}</p>
                      <span className="mt-0.5 inline-block text-[11px] font-medium text-accent">
                        {item.badge}
                      </span>
                    </div>
                    <StatusPill
                      status={found?.status || "unconfigured"}
                      label={
                        found?.status === "connected"
                          ? "Connected"
                          : found?.has_secrets
                            ? "Saved"
                            : "Not Set"
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-muted">{item.hint}</p>
                </button>
              );
            })}
          </div>

          {/* Direct Paste Box */}
          <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-rule bg-panel/40 p-4 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="text-[12px] font-medium text-ink">
                Paste API Key ({selectedProvider === "google_gemini" ? "Gemini" : selectedProvider === "groq_ai" ? "Groq" : "OpenAI"})
              </label>
              <div className="relative mt-1">
                <input
                  type={showKey ? "text" : "password"}
                  disabled={!canManage}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    selectedProvider === "google_gemini"
                      ? "Paste AIza... key from Google AI Studio"
                      : selectedProvider === "groq_ai"
                        ? "Paste gsk_... key from Groq Console"
                        : "Paste sk-... OpenAI key"
                  }
                  className="h-9.5 w-full rounded-[9px] border border-rule bg-surface pl-3 pr-9 text-[13px] text-ink outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="sm:col-span-3">
              <label className="text-[12px] font-medium text-ink">Model ID</label>
              <input
                disabled={!canManage}
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                className="mt-1 h-9.5 w-full rounded-[9px] border border-rule bg-surface px-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div className="flex items-end gap-2 sm:col-span-3">
              {canManage && (
                <Button
                  variant="primary"
                  size="md"
                  className="w-full"
                  disabled={savingKey || !apiKeyInput.trim()}
                  onClick={() => saveApiKey(true)}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {savingKey ? "Verifying..." : "Save & Verify Key"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* SECTION 2 — PRE-TRAINED KC WORKSPACE KNOWLEDGE & TRAINING SETTINGS */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="2. KC Project AI Training & Knowledge Base"
          subtitle="Pre-trained for K. Chinnadurai & Co. (Orders, Team Roles, Shopify Separation, IST SLAs, /shop, and Marketing OS). Edit or add custom rules anytime."
          action={
            canManage ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={savingTraining}
                  onClick={resetDefaults}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset KC Defaults
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingTraining}
                  onClick={() => saveTraining(profile)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Training
                </Button>
              </div>
            ) : null
          }
        />

        <div className="space-y-5 p-5">
          {/* AI Behaviour & Language Preferences */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="text-[12px] font-medium text-muted">
                Active AI Priority
              </label>
              <select
                disabled={!canManage}
                value={profile.preferred_provider}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    preferred_provider: e.target.value as KcAiTrainingProfile["preferred_provider"],
                  }))
                }
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
              >
                <option value="auto">Auto (Gemini Free → Groq Free → Built-in)</option>
                <option value="google_gemini">Google Gemini (Free Tier)</option>
                <option value="groq_ai">Groq Cloud (Free Llama 3.3)</option>
                <option value="openai_ai">OpenAI</option>
                <option value="builtin">KC Built-in Real-Data Engine Only</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">
                Reply Language Mode
              </label>
              <select
                disabled={!canManage}
                value={profile.response_language_mode}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    response_language_mode: e.target
                      .value as KcAiTrainingProfile["response_language_mode"],
                  }))
                }
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
              >
                <option value="auto_match">Auto-Match (English / Tamil / Tanglish)</option>
                <option value="english">English</option>
                <option value="tamil">Tamil Script</option>
                <option value="tanglish">Tanglish</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">
                Analysis Focus Priority
              </label>
              <select
                disabled={!canManage}
                value={profile.report_focus}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    report_focus: e.target.value as KcAiTrainingProfile["report_focus"],
                  }))
                }
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
              >
                <option value="executive_full">Executive Full Project Summary</option>
                <option value="fulfillment_bottlenecks">Fulfillment & Overdue Bottlenecks</option>
                <option value="marketing_roi">Marketing ROI & Customer Inbox</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[12px] font-medium text-muted">
              KC AI Persona & System Instructions
            </label>
            <textarea
              rows={2}
              disabled={!canManage}
              value={profile.brand_persona}
              onChange={(e) =>
                setProfile((p) => ({ ...p, brand_persona: e.target.value }))
              }
              className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[12.5px] text-ink outline-none focus:border-accent"
            />
          </div>

          {/* Trained Modules List */}
          <div className="space-y-3">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">
              Active Training Knowledge Modules ({profile.modules.filter((m) => m.enabled).length} /{" "}
              {profile.modules.length})
            </p>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {profile.modules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-[12px] border border-rule bg-panel/30 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={mod.enabled}
                        onChange={(e) =>
                          setProfile((p) => ({
                            ...p,
                            modules: p.modules.map((m) =>
                              m.id === mod.id
                                ? { ...m, enabled: e.target.checked }
                                : m
                            ),
                          }))
                        }
                        className="h-4 w-4 accent-accent"
                      />
                      <span className="text-[13px] font-semibold text-ink">
                        {mod.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusPill
                        status={mod.is_builtin ? "connected" : "pending"}
                        label={mod.is_builtin ? "KC Pre-Trained" : mod.category}
                      />
                      {!mod.is_builtin && canManage && (
                        <button
                          type="button"
                          onClick={() =>
                            setProfile((p) => ({
                              ...p,
                              modules: p.modules.filter((m) => m.id !== mod.id),
                            }))
                          }
                          aria-label={`Delete ${mod.title}`}
                          className="text-muted hover:text-crimson"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    disabled={!canManage}
                    value={mod.content}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        modules: p.modules.map((m) =>
                          m.id === mod.id ? { ...m, content: e.target.value } : m
                        ),
                      }))
                    }
                    className="w-full rounded-[8px] border border-rule bg-surface p-2 text-[12px] leading-relaxed text-muted outline-none focus:border-accent focus:text-ink"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Add New Custom Training Rule */}
          {canManage && (
            <form
              onSubmit={addCustomRule}
              className="space-y-3 rounded-[12px] border border-dashed border-rule-strong bg-panel/25 p-4"
            >
              <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <BrainCircuit className="h-4 w-4 text-accent" />
                Add New Custom AI Training Rule
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <input
                    required
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="Rule Title (e.g. Silk Saree Custom Blouse Lead Time)"
                    className="h-9 w-full rounded-[9px] border border-rule bg-surface px-3 text-[12.5px] text-ink"
                  />
                </div>
                <select
                  value={newRuleCat}
                  onChange={(e) =>
                    setNewRuleCat(e.target.value as AiTrainingModule["category"])
                  }
                  className="h-9 rounded-[9px] border border-rule bg-surface px-2.5 text-[12.5px] text-ink capitalize"
                >
                  <option value="custom">Custom Rule</option>
                  <option value="brand">Brand & Store</option>
                  <option value="operations">Orders & Fulfillment</option>
                  <option value="marketing">Marketing & Sales</option>
                  <option value="team">Team & Workflow</option>
                  <option value="reporting">Reports & Analytics</option>
                </select>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  required
                  value={newRuleContent}
                  onChange={(e) => setNewRuleContent(e.target.value)}
                  placeholder="Enter exact business rule, SOP, pricing rule, or workflow instructions for AI..."
                  className="h-9 flex-1 rounded-[9px] border border-rule bg-surface px-3 text-[12.5px] text-ink"
                />
                <Button type="submit" variant="secondary" size="md">
                  <Plus className="h-3.5 w-3.5" />
                  Train AI Rule
                </Button>
              </div>
            </form>
          )}
        </div>
      </SurfaceCard>

      {/* SECTION 3 — LIVE AI TRAINING SANDBOX TESTER */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="3. Test Trained KC Live AI"
          subtitle="Verify how the trained AI answers project & full report questions right now"
        />
        <div className="space-y-3 p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="h-9.5 flex-1 rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
            />
            <Button
              variant="primary"
              size="md"
              disabled={testingAi}
              onClick={runLiveTest}
            >
              <Send className="h-3.5 w-3.5" />
              {testingAi ? "Testing..." : "Test AI Now"}
            </Button>
          </div>
          {testResult && (
            <div className="rounded-[12px] border border-rule bg-panel/40 p-4 text-[12.5px]">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-accent">
                <Bot className="h-3.5 w-3.5" />
                <span>{testResult.engine}</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
              </div>
              <pre className="whitespace-pre-wrap font-sans leading-relaxed text-ink">
                {testResult.reply}
              </pre>
            </div>
          )}
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
