"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  Eye,
  EyeOff,
  FileUp,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { GroqModelOption } from "@/lib/ai/groq-engine";
import type { KcAiTrainingProfile, AiTrainingModule } from "@/lib/ai/training";
import type {
  AiActionAuditRecord,
  AiPersonalityMode,
  AiUsageLogRecord,
  KnowledgeCollection,
  KnowledgeDocumentRecord,
} from "@/lib/ai/types";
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
import { StatusPill, formatIstShort } from "@/components/marketing/marketing-ui";

export function AiStudioView({
  initialProfile,
  initialAiProviders,
  initialDocs,
  collections,
  initialUsageLogs,
  initialActionAudits,
  userRole,
}: {
  initialProfile: KcAiTrainingProfile;
  initialAiProviders: MarketingProviderConfig[];
  initialDocs: KnowledgeDocumentRecord[];
  collections: Array<{ id: KnowledgeCollection; label: string }>;
  initialUsageLogs: AiUsageLogRecord[];
  initialActionAudits: AiActionAuditRecord[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<
    "keys" | "knowledge" | "training" | "usage"
  >("keys");

  const [profile, setProfile] = useState<KcAiTrainingProfile>(initialProfile);
  const [aiProviders, setAiProviders] =
    useState<MarketingProviderConfig[]>(initialAiProviders);
  const [docs, setDocs] = useState<KnowledgeDocumentRecord[]>(initialDocs);
  const [usageLogs, setUsageLogs] = useState<AiUsageLogRecord[]>(initialUsageLogs);
  const [groqModels, setGroqModels] = useState<GroqModelOption[]>([]);
  const [geminiModels, setGeminiModels] = useState<GroqModelOption[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);

  // API Key Setup (Google Gemini / Groq Primary + Optional Fallbacks)
  const initialSelected = (() => {
    const gem = initialAiProviders.find((p) => p.provider_key === "google_gemini");
    const groq = initialAiProviders.find((p) => p.provider_key === "groq_ai");
    if (
      initialProfile.preferred_provider === "google_gemini" ||
      ((gem?.status === "connected" || gem?.has_secrets) && !groq?.has_secrets)
    ) {
      return "google_gemini" as const;
    }
    return "groq_ai" as const;
  })();
  const [selectedProvider, setSelectedProvider] = useState<
    "groq_ai" | "google_gemini" | "openai_ai"
  >(initialSelected);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [modelInput, setModelInput] = useState(
    initialSelected === "google_gemini" ? "gemini-2.5-flash" : "llama-3.3-70b-versatile"
  );
  const [savingKey, setSavingKey] = useState(false);

  // Knowledge Base Ingestion
  const [kbSourceMode, setKbSourceMode] = useState<"manual" | "file" | "url">("manual");
  const [kbTitle, setKbTitle] = useState("");
  const [kbCollection, setKbCollection] =
    useState<KnowledgeCollection>("company_profile");
  const [kbContent, setKbContent] = useState("");
  const [kbUrl, setKbUrl] = useState("");
  const [kbFile, setKbFile] = useState<File | null>(null);
  const [savingKb, setSavingKb] = useState(false);
  const [ragQuery, setRagQuery] = useState("");
  const [ragHits, setRagHits] = useState<
    Array<{ title: string; collection: string; snippet: string; score: number }>
  >([]);

  // Pre-trained / Custom Training Rules
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleCat, setNewRuleCat] =
    useState<AiTrainingModule["category"]>("custom");
  const [newRuleContent, setNewRuleContent] = useState("");
  const [savingTraining, setSavingTraining] = useState(false);

  // Live Sandbox Test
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
  const selectedProviderState = aiProviders.find(
    (p) => p.provider_key === selectedProvider
  );

  function selectProvider(key: "groq_ai" | "google_gemini" | "openai_ai") {
    setSelectedProvider(key);
    setApiKeyInput("");
    const existing = aiProviders.find((p) => p.provider_key === key);
    const savedModel = existing?.config?.model ? String(existing.config.model) : "";
    if (savedModel) setModelInput(savedModel);
    else if (key === "groq_ai") setModelInput("llama-3.3-70b-versatile");
    else if (key === "google_gemini") setModelInput("gemini-2.5-flash");
    else setModelInput("gpt-4o-mini");
  }

  async function saveApiKey(verifyLive = true) {
    if (!canManage) {
      pushToast("Sign in as Team Lead or Ecommerce Manager to edit AI keys", {
        variant: "error",
      });
      return;
    }
    if (!apiKeyInput.trim()) {
      pushToast("Paste an API key first", { variant: "error" });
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
      if (Array.isArray(json.aiProviders)) setAiProviders(json.aiProviders);
      if (json.profile) setProfile(json.profile);
      setApiKeyInput("");
      pushToast(json.message || "AI key saved", {
        variant: json.ok === false ? "error" : "success",
      });
      if (json.ok) void refreshModels();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingKey(false);
    }
  }

  async function disconnectApiKey() {
    if (!canManage) return;
    setSavingKey(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disconnect_ai_key",
          provider_key: selectedProvider,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to disconnect key");
      if (Array.isArray(json.aiProviders)) setAiProviders(json.aiProviders);
      if (json.profile) setProfile(json.profile);
      setApiKeyInput("");
      pushToast(json.message || "API key removed cleanly", { variant: "info" });
      void refreshModels();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingKey(false);
    }
  }

  async function refreshModels() {
    setFetchingModels(true);
    try {
      const res = await fetch("/api/ai/models");
      const json = await res.json();
      if (res.ok) {
        const gqList: GroqModelOption[] = json.groq?.models || [];
        const gemList: GroqModelOption[] = json.gemini?.models || [];
        setGroqModels(gqList);
        setGeminiModels(gemList);
        if (json.usage_logs) setUsageLogs(json.usage_logs);

        if (json.gemini?.connected && json.groq?.connected) {
          pushToast(`Loaded ${gemList.length} Gemini + ${gqList.length} Groq models`, {
            variant: "success",
          });
        } else if (json.gemini?.connected) {
          pushToast(`Loaded ${gemList.length} live Google Gemini models`, {
            variant: "success",
          });
        } else if (json.groq?.connected) {
          pushToast(`Loaded ${gqList.length} live Groq models`, {
            variant: "success",
          });
        } else {
          pushToast(
            json.gemini?.configured
              ? json.gemini?.error || "Check your Gemini API key"
              : json.groq?.error || "Connect a Gemini or Groq API key above first.",
            { variant: "info" }
          );
        }
      }
    } finally {
      setFetchingModels(false);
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
          default_personality: nextProfile.default_personality,
          groq_fast_model: nextProfile.groq_fast_model,
          groq_tool_model: nextProfile.groq_tool_model,
          allow_gemini_fallback: nextProfile.allow_gemini_fallback,
          allow_paid_fallback: nextProfile.allow_paid_fallback,
          daily_user_token_limit: nextProfile.daily_user_token_limit,
          feature_toggles: nextProfile.feature_toggles,
          brand_persona: nextProfile.brand_persona,
          response_language_mode: nextProfile.response_language_mode,
          report_focus: nextProfile.report_focus,
          modules: nextProfile.modules,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setProfile(json.profile);
      pushToast("AI Settings & Training saved cleanly", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", { variant: "error" });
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
      pushToast("Reset to pre-trained KC Workspace knowledge", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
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

  async function saveKnowledgeDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setSavingKb(true);
    try {
      let res: Response;
      if (kbSourceMode === "file") {
        if (!kbFile) {
          pushToast("Choose a file (.txt, .md, .csv, .pdf, .docx)", { variant: "error" });
          setSavingKb(false);
          return;
        }
        const form = new FormData();
        form.append("file", kbFile);
        form.append("title", kbTitle.trim() || kbFile.name);
        form.append("collection", kbCollection);
        res = await fetch("/api/ai/knowledge", { method: "POST", body: form });
      } else {
        res = await fetch("/api/ai/knowledge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: kbTitle.trim(),
            collection: kbCollection,
            source_type: kbSourceMode === "url" ? "url" : "manual",
            url: kbSourceMode === "url" ? kbUrl.trim() : undefined,
            content: kbSourceMode === "manual" ? kbContent.trim() : undefined,
          }),
        });
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to index document");
      setDocs((prev) => [json.document, ...prev]);
      setKbTitle("");
      setKbContent("");
      setKbUrl("");
      setKbFile(null);
      pushToast(`Indexed "${json.document.title}" (${json.document.chunk_count} chunks)`, {
        description: json.warning,
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingKb(false);
    }
  }

  async function testRagRetrieval() {
    if (!ragQuery.trim()) return;
    const res = await fetch(`/api/ai/knowledge?q=${encodeURIComponent(ragQuery.trim())}`);
    const json = await res.json();
    if (res.ok) setRagHits(json.hits || []);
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
          isTemporary: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Test failed");
      setTestResult({ reply: json.reply, engine: json.engine });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Test failed", { variant: "error" });
    } finally {
      setTestingAi(false);
    }
  }

  const totalTokensIn = usageLogs.reduce((s, u) => s + (u.tokens_in || 0), 0);
  const totalTokensOut = usageLogs.reduce((s, u) => s + (u.tokens_out || 0), 0);
  const avgLatency =
    usageLogs.length > 0
      ? Math.round(usageLogs.reduce((s, u) => s + (u.latency_ms || 0), 0) / usageLogs.length)
      : 0;
  const rateLimitCount = usageLogs.filter((u) => u.status === "rate_limited").length;

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="AI & Intelligence · Gemini & Groq Cloud, RAG Knowledge Base, Personality & Telemetry"
        title="AI API Keys & Training Studio"
        description="Connect Google Gemini or Groq Cloud AI, upload searchable company SOPs/PDFs/URLs (RAG), train KC business rules, and monitor token usage."
        actions={
          <Link href="/ai">
            <Button variant="primary" size="md">
              <Bot className="h-4 w-4" />
              Open Full KC Live AI Chat
            </Button>
          </Link>
        }
      />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-rule pb-3">
        {(
          [
            { id: "keys", label: "1. AI Providers & Routing" },
            { id: "knowledge", label: `2. Knowledge Base RAG (${docs.length})` },
            { id: "training", label: "3. Personality & Pre-Trained KC Rules" },
            { id: "usage", label: `4. Usage & Action Audits (${usageLogs.length})` },
          ] as const
        ).map((t) => (
          <Button
            key={t.id}
            variant={activeTab === t.id ? "primary" : "subtle"}
            size="sm"
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: PROVIDERS, GROQ MODELS & FALLBACK GOVERNANCE */}
      {activeTab === "keys" && (
        <div className="space-y-4">
          <SurfaceCard padding="none">
            <SectionHeader
              title="Paste AI API Key (Google Gemini / Groq Free Tiers + Paid Opt-In)"
              subtitle="Use Google Gemini or Groq Cloud AI with all 38 KC live tools; paid OpenAI stays strictly OFF unless enabled by Admin."
            />
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(
                  [
                    {
                      key: "google_gemini",
                      title: "Google Gemini 2.5 Flash",
                      badge: "Free Tier · Natural & Multimodal",
                      hint: "Free key at aistudio.google.com · Works with KC tools & Tamil/Tanglish",
                    },
                    {
                      key: "groq_ai",
                      title: "Groq Cloud AI (Llama 3.3)",
                      badge: "Free Tier · Tool Calling",
                      hint: "Free key at console.groq.com · Fast streaming & native tool calling",
                    },
                    {
                      key: "openai_ai",
                      title: "OpenAI GPT-4o Mini",
                      badge: "Paid Fallback (Admin Opt-In)",
                      hint: "Requires Admin Paid Fallback enabled below",
                    },
                  ] as const
                ).map((item) => {
                  const found = aiProviders.find((p) => p.provider_key === item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => selectProvider(item.key)}
                      className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                        selectedProvider === item.key
                          ? "border-accent bg-accent-soft/50"
                          : "border-rule bg-panel/30 hover:border-rule-strong"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-ink">{item.title}</p>
                          <span className="text-[11px] font-medium text-accent">{item.badge}</span>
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

              <div className="space-y-3 rounded-[12px] border border-rule bg-panel/40 p-4">
                {!canManage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-amber/40 bg-amber-soft/40 px-3 py-2 text-[12px] text-amber">
                    <span>
                      Read-only role ({userRole.replace(/_/g, " ")}): Sign in as Team Lead (Deepak) or Ecommerce Manager (Kanish) to change or remove AI API keys.
                    </span>
                    <Link href="/profile" className="font-semibold underline">
                      Switch Account
                    </Link>
                  </div>
                )}

                {selectedProviderState?.has_secrets && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-emerald/30 bg-emerald-soft/40 px-3 py-2 text-[12px] text-emerald">
                    <span>
                      An API key is currently saved for <strong>{selectedProvider}</strong>. Paste a new key below to replace it, or disconnect it.
                    </span>
                    {canManage && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={savingKey}
                        onClick={disconnectApiKey}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Disconnect Key
                      </Button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="text-[12px] font-medium text-ink">
                      {selectedProviderState?.has_secrets
                        ? `Replace API Key (${selectedProvider})`
                        : `Paste API Key (${selectedProvider})`}
                    </label>
                    <div className="relative mt-1">
                      <input
                        name={`ai-api-key-${selectedProvider}`}
                        autoComplete="new-password"
                        spellCheck={false}
                        type={showKey ? "text" : "password"}
                        disabled={!canManage}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={
                          selectedProviderState?.has_secrets
                            ? "•••••••••••• (paste new key to replace)"
                            : selectedProvider === "groq_ai"
                              ? "gsk_... from console.groq.com"
                              : selectedProvider === "google_gemini"
                                ? "AIza... from aistudio.google.com"
                                : "sk-... OpenAI key"
                        }
                        className="h-10 w-full rounded-[9px] border border-rule bg-surface pl-3 pr-9 text-[13px] text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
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
                    <label className="text-[12px] font-medium text-ink">Default Model ID</label>
                    <input
                      disabled={!canManage}
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      className="mt-1 h-10 w-full rounded-[9px] border border-rule bg-surface px-3 text-[13px] text-ink disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                  <div className="flex items-end gap-2 sm:col-span-4">
                    {canManage && (
                      <>
                        <Button
                          variant="primary"
                          size="md"
                          className="flex-1"
                          disabled={savingKey || !apiKeyInput.trim()}
                          onClick={() => saveApiKey(true)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {savingKey ? "Saving..." : "Save & Verify Key"}
                        </Button>
                        <Button
                          variant="secondary"
                          size="md"
                          disabled={savingKey || !apiKeyInput.trim()}
                          title="Save key directly without waiting for live verification"
                          onClick={() => saveApiKey(false)}
                        >
                          Save Only
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </SurfaceCard>

          {/* AI Engine Routing & Fallback Governance */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="AI Engine Routing & Admin Feature Toggles"
              subtitle="Choose your primary AI provider (Google Gemini or Groq), inspect live models, and guard paid fallbacks"
              action={
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={fetchingModels}
                    onClick={refreshModels}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${fetchingModels ? "animate-spin" : ""}`} />
                    Fetch Live Models
                  </Button>
                  {canManage && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingTraining}
                      onClick={() => saveTraining(profile)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Routing Rules
                    </Button>
                  )}
                </div>
              }
            />
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Primary AI Provider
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
                    <option value="google_gemini">Google Gemini (Primary)</option>
                    <option value="auto">Auto (Connected Free Key)</option>
                    <option value="groq_ai">Groq Cloud AI (Primary)</option>
                    <option value="openai_ai">OpenAI (Paid Opt-In)</option>
                    <option value="builtin">Built-in Telemetry Only</option>
                  </select>
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Groq Fast Model (if Groq used)
                  </label>
                  <input
                    disabled={!canManage}
                    value={profile.groq_fast_model}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, groq_fast_model: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Groq Reasoning Model (if Groq used)
                  </label>
                  <input
                    disabled={!canManage}
                    value={profile.groq_tool_model}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, groq_tool_model: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Daily Per-User Token Limit
                  </label>
                  <input
                    type="number"
                    disabled={!canManage}
                    value={profile.daily_user_token_limit}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        daily_user_token_limit: Number(e.target.value) || 120000,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink tabular-nums"
                  />
                </div>
              </div>

              {geminiModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-rule bg-panel/30 p-3">
                  <span className="mr-2 text-[11.5px] font-semibold text-emerald">
                    Live Gemini Models:
                  </span>
                  {geminiModels.slice(0, 10).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedProvider("google_gemini");
                        setModelInput(m.id);
                      }}
                      className="rounded-[6px] border border-rule bg-surface px-2 py-0.5 font-mono text-[11px] text-ink hover:border-accent"
                    >
                      {m.id}
                    </button>
                  ))}
                </div>
              )}

              {groqModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-rule bg-panel/30 p-3">
                  <span className="mr-2 text-[11.5px] font-semibold text-muted">
                    Live Groq Models:
                  </span>
                  {groqModels.slice(0, 10).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setProfile((p) => ({ ...p, groq_tool_model: m.id }))
                      }
                      className="rounded-[6px] border border-rule bg-surface px-2 py-0.5 font-mono text-[11px] text-ink hover:border-accent"
                    >
                      {m.id} {m.supports_tools ? "(Tools)" : ""}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-[12.5px]">
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_gemini_fallback}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        allow_gemini_fallback: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Allow Free Gemini Fallback
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_paid_fallback}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        allow_paid_fallback: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-crimson"
                  />
                  <ShieldAlert className="h-3.5 w-3.5 text-amber" />
                  Authorize Paid OpenAI Fallback
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.feature_toggles.actions_enabled}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        feature_toggles: {
                          ...p.feature_toggles,
                          actions_enabled: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Enable Confirmed AI Actions
                </label>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 2: ADVANCED COMPANY KNOWLEDGE BASE (18 COLLECTIONS RAG) */}
      {activeTab === "knowledge" && (
        <div className="space-y-4">
          <SurfaceCard padding="none">
            <SectionHeader
              title="Add Company Knowledge (RAG Indexing — Not Weight Fine-Tuning)"
              subtitle="Supports Manual Text, PDF / DOCX / CSV / TXT / MD Upload, and Authorized HTTPS URLs with hybrid semantic retrieval."
            />
            <form onSubmit={saveKnowledgeDoc} className="space-y-4 p-5">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "manual", label: "Manual Text" },
                    { id: "file", label: "Upload File (PDF / DOCX / CSV / TXT)" },
                    { id: "url", label: "Authorized HTTPS URL" },
                  ] as const
                ).map((m) => (
                  <Button
                    key={m.id}
                    type="button"
                    variant={kbSourceMode === m.id ? "primary" : "subtle"}
                    size="sm"
                    onClick={() => setKbSourceMode(m.id)}
                  >
                    {m.id === "file" && <FileUp className="h-3.5 w-3.5" />}
                    {m.id === "url" && <Globe className="h-3.5 w-3.5" />}
                    {m.label}
                  </Button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[12px] font-medium text-muted">Document Title</label>
                  <input
                    required
                    disabled={!canManage}
                    value={kbTitle}
                    onChange={(e) => setKbTitle(e.target.value)}
                    placeholder="Kanchipuram Bridal Silk Care & Return SOP"
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Knowledge Collection (18 Categories)
                  </label>
                  <select
                    disabled={!canManage}
                    value={kbCollection}
                    onChange={(e) => setKbCollection(e.target.value as KnowledgeCollection)}
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {kbSourceMode === "manual" && (
                <textarea
                  required
                  rows={4}
                  disabled={!canManage}
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="Paste company SOP, branch address, pricing rule, return policy, or FAQ..."
                  className="w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink"
                />
              )}
              {kbSourceMode === "file" && (
                <input
                  type="file"
                  accept=".txt,.md,.csv,.json,.pdf,.docx"
                  disabled={!canManage}
                  onChange={(e) => setKbFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-[10px] border border-dashed border-rule-strong bg-panel/40 p-4 text-[12.5px] text-ink"
                />
              )}
              {kbSourceMode === "url" && (
                <input
                  required
                  type="url"
                  disabled={!canManage}
                  value={kbUrl}
                  onChange={(e) => setKbUrl(e.target.value)}
                  placeholder="https://kchinnadurai.in/policies/shipping-policy"
                  className="h-9.5 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              )}

              {canManage && (
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="md" disabled={savingKb}>
                    <Plus className="h-4 w-4" />
                    {savingKb ? "Chunking & Indexing..." : "Index Knowledge Document"}
                  </Button>
                </div>
              )}
            </form>
          </SurfaceCard>

          {/* Hybrid RAG Search Tester + Document Repository */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Indexed Knowledge Base & Hybrid Retrieval Tester"
              subtitle={`${docs.length} uploaded knowledge documents`}
            />
            <div className="space-y-4 p-5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
                  <input
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    placeholder="Test RAG retrieval query (e.g. shipping return days or silk saree)..."
                    className="h-9 w-full rounded-[9px] border border-rule bg-panel/60 pl-8 pr-3 text-[12.5px] text-ink"
                  />
                </div>
                <Button variant="secondary" size="md" onClick={testRagRetrieval}>
                  Test Retrieval
                </Button>
              </div>

              {ragHits.length > 0 && (
                <div className="space-y-2 rounded-[10px] border border-rule bg-panel/40 p-3 text-[12px]">
                  {ragHits.map((h, i) => (
                    <div key={i} className="border-b border-rule pb-2 last:border-b-0 last:pb-0">
                      <p className="font-semibold text-ink">
                        {h.title} · {h.collection} (score {h.score})
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-muted">{h.snippet}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-rule rounded-[12px] border border-rule">
                {docs.length === 0 ? (
                  <p className="p-5 text-center text-[12.5px] text-muted">
                    No uploaded PDFs/docs yet — add your first company policy or SOP above. Pre-trained KC modules remain active underneath.
                  </p>
                ) : (
                  docs.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">
                          {d.title}{" "}
                          <span className="ml-1 text-[11px] font-normal text-muted">
                            v{d.version} · {d.chunk_count} chunks · {d.source_type}
                          </span>
                        </p>
                        <p className="text-[11.5px] text-muted capitalize">
                          {d.collection.replace(/_/g, " ")} · Updated {formatIstShort(d.updated_at)}
                        </p>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/ai/knowledge?id=${encodeURIComponent(d.id)}`, {
                              method: "DELETE",
                            });
                            if (res.ok) {
                              setDocs((prev) => prev.filter((x) => x.id !== d.id));
                              pushToast("Deleted knowledge document", { variant: "info" });
                            }
                          }}
                          className="text-muted hover:text-crimson"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 3: PERSONALITY STUDIO & PRE-TRAINED KC MODULES */}
      {activeTab === "training" && (
        <div className="space-y-4">
          <SurfaceCard padding="none">
            <SectionHeader
              title="AI Personality Studio & Pre-Trained KC Modules"
              subtitle="Pre-trained for K. Chinnadurai & Co. — customize tone, language, and operational rules."
              action={
                canManage ? (
                  <div className="flex gap-2">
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-[12px] font-medium text-muted">
                    Default Personality Mode
                  </label>
                  <select
                    disabled={!canManage}
                    value={profile.default_personality}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        default_personality: e.target.value as AiPersonalityMode,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
                  >
                    <option value="auto_adaptive">Auto Adaptive (Default)</option>
                    <option value="friendly_companion">Friendly Companion</option>
                    <option value="professional_executive">Professional Executive</option>
                    <option value="business_analyst">Business Analyst</option>
                    <option value="marketing_strategist">Marketing Strategist</option>
                    <option value="technical_expert">Technical Expert</option>
                    <option value="creative_partner">Creative Partner</option>
                  </select>
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">Reply Language</label>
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
                    <option value="auto_match">Auto Match (EN/TA/Tanglish/HI)</option>
                    <option value="english">English</option>
                    <option value="tamil">Tamil</option>
                    <option value="tanglish">Tanglish</option>
                    <option value="hindi">Hindi</option>
                    <option value="hinglish">Hinglish</option>
                  </select>
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted">Report Focus</label>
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
                    <option value="executive_full">Executive Full Summary</option>
                    <option value="fulfillment_bottlenecks">Fulfillment Bottlenecks</option>
                    <option value="marketing_roi">Marketing ROI</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[12px] font-medium text-muted">
                  Core System Personality
                </label>
                <textarea
                  rows={2}
                  disabled={!canManage}
                  value={profile.brand_persona}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, brand_persona: e.target.value }))
                  }
                  className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[12.5px] text-ink"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {profile.modules.map((mod) => (
                  <div
                    key={mod.id}
                    className="space-y-2 rounded-[12px] border border-rule bg-panel/30 p-3.5"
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
                                m.id === mod.id ? { ...m, enabled: e.target.checked } : m
                              ),
                            }))
                          }
                          className="h-4 w-4 accent-accent"
                        />
                        <span className="text-[13px] font-semibold text-ink">{mod.title}</span>
                      </div>
                      <StatusPill
                        status={mod.is_builtin ? "connected" : "pending"}
                        label={mod.is_builtin ? "KC Pre-Trained" : mod.category}
                      />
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
                      className="w-full rounded-[8px] border border-rule bg-surface p-2 text-[12px] text-muted focus:text-ink"
                    />
                  </div>
                ))}
              </div>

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
                    <input
                      required
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder="Rule Title (e.g. Silk Saree Custom Blouse Lead Time)"
                      className="sm:col-span-2 h-9 rounded-[9px] border border-rule bg-surface px-3 text-[12.5px] text-ink"
                    />
                    <select
                      value={newRuleCat}
                      onChange={(e) =>
                        setNewRuleCat(e.target.value as AiTrainingModule["category"])
                      }
                      className="h-9 rounded-[9px] border border-rule bg-surface px-2.5 text-[12.5px] text-ink"
                    >
                      <option value="custom">Custom Rule</option>
                      <option value="brand">Brand &amp; Store</option>
                      <option value="operations">Orders &amp; Fulfillment</option>
                      <option value="marketing">Marketing</option>
                      <option value="team">Team &amp; Workflow</option>
                      <option value="reporting">Reports</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      required
                      value={newRuleContent}
                      onChange={(e) => setNewRuleContent(e.target.value)}
                      placeholder="Enter exact business rule, SOP, or instructions for AI..."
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

          <SurfaceCard padding="none">
            <SectionHeader title="Test Trained KC Live AI" />
            <div className="space-y-3 p-5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  className="h-9.5 flex-1 rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
                <Button variant="primary" size="md" disabled={testingAi} onClick={runLiveTest}>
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
        </div>
      )}

      {/* TAB 4: USAGE TELEMETRY & ACTION AUDITS */}
      {activeTab === "usage" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SurfaceCard padding="sm">
              <p className="text-[11.5px] text-muted">Total AI Requests</p>
              <p className="mt-1 text-[20px] font-semibold text-ink tabular-nums">
                {usageLogs.length}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11.5px] text-muted">Tokens In / Out</p>
              <p className="mt-1 text-[16px] font-semibold text-ink tabular-nums">
                {totalTokensIn.toLocaleString("en-IN")} / {totalTokensOut.toLocaleString("en-IN")}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11.5px] text-muted">Avg Response Latency</p>
              <p className="mt-1 text-[20px] font-semibold text-ink tabular-nums">
                {avgLatency} ms
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11.5px] text-muted">Rate-Limit Events</p>
              <p className="mt-1 text-[20px] font-semibold text-crimson tabular-nums">
                {rateLimitCount}
              </p>
            </SurfaceCard>
          </div>

          <SurfaceCard padding="none">
            <SectionHeader title="Recent AI Usage Telemetry" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5">Provider / Model</th>
                    <th className="px-4 py-2.5">Intent</th>
                    <th className="px-4 py-2.5">Tools</th>
                    <th className="px-4 py-2.5">Tokens</th>
                    <th className="px-4 py-2.5">Latency</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {usageLogs.slice(0, 15).map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2 font-medium text-ink">
                        {u.provider} · {u.model}
                      </td>
                      <td className="px-4 py-2 text-muted">{u.intent}</td>
                      <td className="px-4 py-2 tabular-nums text-muted">
                        {u.tools_count} ({u.tool_duration_ms}ms)
                      </td>
                      <td className="px-4 py-2 tabular-nums text-muted">
                        {u.tokens_in} / {u.tokens_out}
                      </td>
                      <td className="px-4 py-2 tabular-nums text-muted">{u.latency_ms}ms</td>
                      <td className="px-4 py-2">
                        <StatusPill status={u.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>

          <SurfaceCard padding="none">
            <SectionHeader title="AI Action Confirmation Audit Trail" />
            <div className="divide-y divide-rule">
              {initialActionAudits.length === 0 ? (
                <p className="p-4 text-[12.5px] text-muted">
                  No workspace write actions executed by AI yet.
                </p>
              ) : (
                initialActionAudits.slice(0, 12).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between px-4 py-2.5 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold text-ink">{a.action_type}</p>
                      <p className="text-muted">{formatIstShort(a.created_at)}</p>
                    </div>
                    <StatusPill status={a.status} />
                  </div>
                ))
              )}
            </div>
          </SurfaceCard>
        </div>
      )}
    </PageTransition>
  );
}
