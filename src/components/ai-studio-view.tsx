"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileUp,
  FlaskConical,
  Globe,
  KeyRound,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import type { KcAiTrainingProfile, AiTrainingModule } from "@/lib/ai/training";
import type { WorkspaceModuleDescriptor } from "@/lib/ai/registry";
import type {
  AiActionAuditRecord,
  AiConversationRecord,
  AiDiagnosticLogRecord,
  AiPersonalityMode,
  AiProviderConfigView,
  AiProviderKey,
  AiProviderStatus,
  AiUsageLogRecord,
  AiUserMemoryRecord,
  KnowledgeCollection,
  KnowledgeDocumentRecord,
} from "@/lib/ai/types";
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
import { formatIstShort } from "@/components/marketing/marketing-ui";

type StudioTab =
  | "engine"
  | "playground"
  | "knowledge"
  | "intelligence"
  | "personality"
  | "memory"
  | "usage"
  | "diagnostics";

interface WorkspaceToolMeta {
  name: string;
  description: string;
  module: string;
  required_permission: string;
  permitted: boolean;
}

const STATUS_BADGE_MAP: Record<
  AiProviderStatus,
  { label: string; tone: string }
> = {
  not_configured: { label: "Not Configured", tone: "bg-panel text-muted border-rule" },
  key_saved: { label: "Key Saved (Untested)", tone: "bg-amber-soft text-amber border-amber/30" },
  verifying: { label: "Verifying…", tone: "bg-panel text-ink border-rule" },
  connected_tested: { label: "Connected & Tested", tone: "bg-emerald-soft text-emerald border-emerald/30" },
  invalid_api_key: { label: "Invalid API Key", tone: "bg-crimson-soft text-crimson border-crimson/30" },
  model_unavailable: { label: "Model Unavailable", tone: "bg-crimson-soft text-crimson border-crimson/30" },
  quota_exceeded: { label: "Quota Exceeded", tone: "bg-amber-soft text-amber border-amber/30" },
  permission_denied: { label: "Permission Denied", tone: "bg-crimson-soft text-crimson border-crimson/30" },
  connection_failed: { label: "Connection Failed", tone: "bg-crimson-soft text-crimson border-crimson/30" },
};

export function AiStudioView({
  initialProfile,
  initialProviders,
  initialDocs,
  collections,
  initialUsageLogs,
  initialDiagnosticLogs,
  initialActionAudits,
  initialMemories,
  initialConversations,
  workspaceModules,
  workspaceTools,
  userRole,
}: {
  initialProfile: KcAiTrainingProfile;
  initialProviders: AiProviderConfigView[];
  initialDocs: KnowledgeDocumentRecord[];
  collections: Array<{ id: KnowledgeCollection; label: string }>;
  initialUsageLogs: AiUsageLogRecord[];
  initialDiagnosticLogs: AiDiagnosticLogRecord[];
  initialActionAudits: AiActionAuditRecord[];
  initialMemories: AiUserMemoryRecord[];
  initialConversations: AiConversationRecord[];
  workspaceModules: WorkspaceModuleDescriptor[];
  workspaceTools: WorkspaceToolMeta[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<StudioTab>("engine");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab") as StudioTab | null;
    if (
      t &&
      [
        "engine",
        "playground",
        "knowledge",
        "intelligence",
        "personality",
        "memory",
        "usage",
        "diagnostics",
      ].includes(t)
    ) {
      setActiveTab(t);
    }
  }, []);

  const [profile, setProfile] = useState<KcAiTrainingProfile>(initialProfile);
  const [providers, setProviders] = useState<AiProviderConfigView[]>(initialProviders);
  const [docs, setDocs] = useState<KnowledgeDocumentRecord[]>(initialDocs);
  const [usageLogs, setUsageLogs] = useState<AiUsageLogRecord[]>(initialUsageLogs);
  const [diagnosticLogs, setDiagnosticLogs] =
    useState<AiDiagnosticLogRecord[]>(initialDiagnosticLogs);
  const [memories, setMemories] = useState<AiUserMemoryRecord[]>(initialMemories);

  // Tab 1: AI Engine Key & Role-Model Form
  const [selectedProviderKey, setSelectedProviderKey] =
    useState<AiProviderKey>("google_gemini");
  const activeProv =
    providers.find((p) => p.provider_key === selectedProviderKey) || providers[0];

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [defaultModelInput, setDefaultModelInput] = useState(
    activeProv?.default_model || ""
  );
  const [fastModelInput, setFastModelInput] = useState(activeProv?.fast_model || "");
  const [analysisModelInput, setAnalysisModelInput] = useState(
    activeProv?.analysis_model || ""
  );
  const [multimodalModelInput, setMultimodalModelInput] = useState(
    activeProv?.multimodal_model || ""
  );
  const [embeddingModelInput, setEmbeddingModelInput] = useState(
    activeProv?.embedding_model || ""
  );
  const [savingEngine, setSavingEngine] = useState(false);
  const [suggestedReplacement, setSuggestedReplacement] = useState<string | null>(null);
  const [capabilityStatus, setCapabilityStatus] = useState<{
    streamingOk?: boolean;
    functionCallingOk?: boolean;
    multimodalOk?: boolean;
    embeddingsOk?: boolean;
  } | null>(null);
  const [discovering, setDiscovering] = useState(false);

  // Tab 2: Model Playground
  const [pgPrompt, setPgPrompt] = useState(
    "Check today's orders summary (IST) and summarize internal pending vs Shopify fulfillment status."
  );
  const [pgModelOverride, setPgModelOverride] = useState("");
  const [pgForceTools, setPgForceTools] = useState(false);
  const [pgRunning, setPgRunning] = useState(false);
  const [pgResult, setPgResult] = useState<{
    ok: boolean;
    reply: string;
    engine: string;
    model: string;
    latency_ms: number;
    correlation_id: string;
    error_code?: string | null;
    tool_calls?: Array<{ name: string; duration_ms: number; summary: string }>;
    raw_workspace_data?: Array<{ source: string; summary: string; data: unknown }>;
  } | null>(null);

  // Tab 3: Knowledge Studio
  const [kbSourceMode, setKbSourceMode] = useState<"manual" | "file" | "url">("manual");
  const [kbTitle, setKbTitle] = useState("");
  const [kbCollection, setKbCollection] =
    useState<KnowledgeCollection>("company_profile");
  const [kbContent, setKbContent] = useState("");
  const [kbUrl, setKbUrl] = useState("");
  const [kbFile, setKbFile] = useState<File | null>(null);
  const [savingKb, setSavingKb] = useState(false);
  const [ragQuery, setRagQuery] = useState("");
  const [ragMeta, setRagMeta] = useState<{ mode: string; durationMs: number } | null>(null);
  const [ragHits, setRagHits] = useState<
    Array<{
      title: string;
      collection: string;
      snippet: string;
      score: number;
      embeddingStatus: string;
    }>
  >([]);

  // Tab 4: Workspace Intelligence Tool Tester
  const [testingTool, setTestingTool] = useState<string | null>(null);
  const [toolTestOutput, setToolTestOutput] = useState<{
    name: string;
    duration_ms: number;
    ok: boolean;
    data: unknown;
  } | null>(null);

  // Tab 5: Personality & Instructions
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleCat, setNewRuleCat] =
    useState<AiTrainingModule["category"]>("custom");
  const [newRuleContent, setNewRuleContent] = useState("");
  const [savingTraining, setSavingTraining] = useState(false);

  // Tab 6: Memory Manager
  const [newMemKey, setNewMemKey] = useState("");
  const [newMemContent, setNewMemContent] = useState("");

  // Tab 8: Raw Non-AI Data Snapshot
  const [rawSnapshot, setRawSnapshot] = useState<Record<string, unknown> | null>(null);

  const canManage =
    userRole === "team_lead" || userRole === "ecommerce_manager";

  const geminiView = providers.find((p) => p.provider_key === "google_gemini");
  const geminiChatModels = (geminiView?.discovered_models || []).filter(
    (m) => m.is_chat_eligible
  );
  const geminiEmbedModels = (geminiView?.discovered_models || []).filter(
    (m) => m.capabilities.embeddings
  );

  function selectProvider(key: AiProviderKey) {
    setSelectedProviderKey(key);
    setApiKeyInput("");
    setSuggestedReplacement(null);
    const p = providers.find((x) => x.provider_key === key);
    setDefaultModelInput(p?.default_model || "");
    setFastModelInput(p?.fast_model || "");
    setAnalysisModelInput(p?.analysis_model || "");
    setMultimodalModelInput(p?.multimodal_model || "");
    setEmbeddingModelInput(p?.embedding_model || "");
  }

  async function saveProvider(options: {
    verifyLive: boolean;
    testStreaming?: boolean;
    testFunctionCalling?: boolean;
    testMultimodal?: boolean;
    testEmbeddings?: boolean;
    action?: "save_ai_key" | "test_capabilities";
  }) {
    if (!canManage) {
      pushToast("Sign in as Team Lead or Ecommerce Manager to modify AI Engine settings", {
        variant: "error",
      });
      return;
    }
    if (options.action !== "test_capabilities" && !apiKeyInput.trim() && !activeProv?.has_key) {
      pushToast("Paste an API key first", { variant: "error" });
      return;
    }
    setSavingEngine(true);
    setSuggestedReplacement(null);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: options.action || "save_ai_key",
          provider_key: selectedProviderKey,
          api_key: apiKeyInput.trim() || undefined,
          default_model: defaultModelInput.trim() || undefined,
          fast_model: fastModelInput.trim() || undefined,
          analysis_model: analysisModelInput.trim() || undefined,
          multimodal_model: multimodalModelInput.trim() || undefined,
          embedding_model: embeddingModelInput.trim() || undefined,
          verify_live: options.verifyLive,
          test_streaming: options.testStreaming,
          test_function_calling: options.testFunctionCalling,
          test_multimodal: options.testMultimodal,
          test_embeddings: options.testEmbeddings,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update AI provider");
      if (Array.isArray(json.providers)) {
        setProviders(json.providers);
        const updated = (json.providers as AiProviderConfigView[]).find(
          (x) => x.provider_key === selectedProviderKey
        );
        if (updated) {
          setDefaultModelInput(updated.default_model || "");
          setFastModelInput(updated.fast_model || "");
          setAnalysisModelInput(updated.analysis_model || "");
          setMultimodalModelInput(updated.multimodal_model || "");
          setEmbeddingModelInput(updated.embedding_model || "");
        }
      }
      if (json.profile) setProfile(json.profile);
      if (json.suggestedReplacement) setSuggestedReplacement(json.suggestedReplacement);
      if (
        json.streamingOk !== undefined ||
        json.functionCallingOk !== undefined ||
        json.multimodalOk !== undefined ||
        json.embeddingsOk !== undefined
      ) {
        setCapabilityStatus({
          streamingOk: json.streamingOk,
          functionCallingOk: json.functionCallingOk,
          multimodalOk: json.multimodalOk,
          embeddingsOk: json.embeddingsOk,
        });
      }
      setApiKeyInput("");
      pushToast(json.message || "AI Engine updated", {
        variant: json.ok === false ? "error" : "success",
      });
      if (json.ok) void discoverLiveModels(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingEngine(false);
    }
  }

  async function disconnectKey() {
    if (!canManage) return;
    setSavingEngine(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disconnect_ai_key",
          provider_key: selectedProviderKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Disconnect failed");
      if (Array.isArray(json.providers)) setProviders(json.providers);
      if (json.profile) setProfile(json.profile);
      setDefaultModelInput("");
      setFastModelInput("");
      setAnalysisModelInput("");
      setMultimodalModelInput("");
      setEmbeddingModelInput("");
      setApiKeyInput("");
      setCapabilityStatus(null);
      setSuggestedReplacement(null);
      pushToast(json.message || "Provider disconnected cleanly", { variant: "info" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingEngine(false);
    }
  }

  async function repairModels(preferredModel?: string) {
    if (!canManage) {
      pushToast("Sign in as Team Lead or Ecommerce Manager to repair AI models", {
        variant: "error",
      });
      return;
    }
    setSavingEngine(true);
    try {
      const res = await fetch("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "repair_models",
          preferred_model: preferredModel || undefined,
          apply_all_roles: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Model repair failed");
      if (Array.isArray(json.providers)) setProviders(json.providers);
      if (json.profile) setProfile(json.profile);
      if (json.repairedModels) {
        setDefaultModelInput(json.repairedModels.default_model || "");
        setFastModelInput(json.repairedModels.fast_model || "");
        setAnalysisModelInput(json.repairedModels.analysis_model || "");
        setMultimodalModelInput(json.repairedModels.multimodal_model || "");
        setEmbeddingModelInput(json.repairedModels.embedding_model || "");
      }
      if (json.provider?.capabilities_summary) {
        setCapabilityStatus({
          streamingOk: json.provider.capabilities_summary.streaming,
          functionCallingOk: json.provider.capabilities_summary.function_calling,
          multimodalOk: json.provider.capabilities_summary.multimodal,
          embeddingsOk: json.provider.capabilities_summary.embeddings,
        });
      }
      setSuggestedReplacement(null);
      pushToast(json.message || "Verified replacement models applied cleanly", {
        variant: json.ok === false ? "error" : "success",
      });
      void discoverLiveModels(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Model repair failed", {
        variant: "error",
      });
    } finally {
      setSavingEngine(false);
    }
  }

  async function discoverLiveModels(showToast = true) {
    setDiscovering(true);
    try {
      const res = await fetch("/api/ai/models?refresh=true");
      const json = await res.json();
      if (res.ok) {
        if (Array.isArray(json.providers)) setProviders(json.providers);
        if (json.usage_logs) setUsageLogs(json.usage_logs);
        if (json.diagnostic_logs) setDiagnosticLogs(json.diagnostic_logs);
        const count = (json.gemini?.models || []).length;
        if (showToast) {
          if (json.gemini?.error) {
            pushToast(json.gemini.error, { variant: "error" });
          } else {
            pushToast(
              `Discovered ${count} live Gemini models (discovery only — click Save & Test Real Generation or Smart Repair to verify)`,
              { variant: "success" }
            );
          }
        }
      }
    } finally {
      setDiscovering(false);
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
          ...nextProfile,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setProfile(json.profile);
      pushToast("AI Engine configuration saved cleanly", { variant: "success" });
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
      pushToast("Personality & KC rules reset to defaults", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingTraining(false);
    }
  }

  async function runPlaygroundTest(customPrompt?: string, forceToolsOverride?: boolean) {
    const promptText = (customPrompt ?? pgPrompt).trim();
    if (!promptText) return;
    if (customPrompt) setPgPrompt(customPrompt);
    setPgRunning(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText,
          currentPath: "/ai-studio",
          isTemporary: true,
          modelOverride: pgModelOverride.trim() || undefined,
          forceTools: forceToolsOverride ?? pgForceTools,
        }),
      });
      const json = await res.json();
      setPgResult(json);
      void discoverLiveModels();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Playground test failed", {
        variant: "error",
      });
    } finally {
      setPgRunning(false);
    }
  }

  async function ingestKnowledgeDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setSavingKb(true);
    try {
      let res: Response;
      if (kbSourceMode === "file") {
        if (!kbFile) throw new Error("Choose a PDF, DOCX, CSV, TXT, or MD file");
        const fd = new FormData();
        fd.append("file", kbFile);
        fd.append("title", kbTitle.trim() || kbFile.name);
        fd.append("collection", kbCollection);
        res = await fetch("/api/ai/knowledge", { method: "POST", body: fd });
      } else {
        if (!kbTitle.trim()) throw new Error("Enter document title");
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
      setDocs((prev) => [
        json.document,
        ...prev.filter((d) => d.id !== json.document.id),
      ]);
      setKbTitle("");
      setKbContent("");
      setKbUrl("");
      setKbFile(null);
      pushToast(
        json.warning ||
          `Indexed "${json.document.title}" (${json.document.chunk_count} chunks · ${json.document.embedding_status})`,
        { variant: "success" }
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Upload failed", { variant: "error" });
    } finally {
      setSavingKb(false);
    }
  }

  async function patchKnowledge(payload: {
    action: "reindex" | "toggle_active" | "sync_builtin_rules";
    id?: string;
    is_active?: boolean;
  }) {
    if (!canManage) return;
    setSavingKb(true);
    try {
      const res = await fetch("/api/ai/knowledge", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Knowledge action failed");
      if (Array.isArray(json.documents)) setDocs(json.documents);
      pushToast(
        payload.action === "sync_builtin_rules"
          ? `Migrated/synced ${json.syncedCount} KC business rule(s) into Layer B Knowledge Studio`
          : "Knowledge document updated",
        { variant: "success" }
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", { variant: "error" });
    } finally {
      setSavingKb(false);
    }
  }

  async function removeKnowledgeDoc(id: string) {
    if (!canManage) return;
    const res = await fetch(`/api/ai/knowledge?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setDocs(json.documents || []);
      pushToast("Knowledge document deleted", { variant: "info" });
    }
  }

  async function testRagRetrieval() {
    if (!ragQuery.trim()) return;
    const res = await fetch(`/api/ai/knowledge?q=${encodeURIComponent(ragQuery.trim())}`);
    const json = await res.json();
    if (res.ok) {
      setRagHits(json.hits || []);
      setRagMeta({ mode: json.retrievalMode, durationMs: json.durationMs });
    }
  }

  async function runSingleToolTest(toolName: string) {
    setTestingTool(toolName);
    try {
      const res = await fetch("/api/ai/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName, args: {} }),
      });
      const json = await res.json();
      if (res.ok) {
        setToolTestOutput({
          name: toolName,
          duration_ms: json.trace?.duration_ms || 0,
          ok: Boolean(json.envelope?.ok),
          data: json.envelope?.data,
        });
      }
    } finally {
      setTestingTool(null);
    }
  }

  async function loadRawNonAiSnapshot() {
    const res = await fetch("/api/ai/tools?snapshot=true");
    const json = await res.json();
    if (res.ok && json.rawSnapshot) setRawSnapshot(json.rawSnapshot);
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

  async function saveMemoryRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemKey.trim() || !newMemContent.trim()) return;
    const res = await fetch("/api/ai/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_memory",
        memory_key: newMemKey.trim(),
        content: newMemContent.trim(),
        category: "fact",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMemories(json.memories || []);
      setNewMemKey("");
      setNewMemContent("");
      pushToast("Saved approved user memory", { variant: "success" });
    }
  }

  async function deleteMemoryRule(id: string) {
    const res = await fetch(`/api/ai/memories?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) setMemories(json.memories || []);
  }

  const totalTokensIn = usageLogs.reduce((s, u) => s + (u.tokens_in || 0), 0);
  const totalTokensOut = usageLogs.reduce((s, u) => s + (u.tokens_out || 0), 0);
  const avgLatency =
    usageLogs.length > 0
      ? Math.round(usageLogs.reduce((s, u) => s + (u.latency_ms || 0), 0) / usageLogs.length)
      : 0;
  const totalChunks = docs.reduce((s, d) => s + (d.chunk_count || 0), 0);

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="KC Live AI 2.0 · Official @google/genai Engine, Native Tools, RAG & Diagnostics"
        title="AI API Keys & Knowledge Studio"
        description="Google Gemini-first administration center with encrypted key management, live capability discovery, 4-layer RAG Knowledge Studio, tool registry, and request diagnostics."
        actions={
          <Link href="/ai">
            <Button variant="primary" size="md">
              <Bot className="h-4 w-4" />
              Open Full KC Live AI Chat
            </Button>
          </Link>
        }
      />

      {/* 8-Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-rule pb-3">
        {(
          [
            { id: "engine", label: "1. AI Engine" },
            { id: "playground", label: "2. Model Playground" },
            { id: "knowledge", label: `3. Knowledge Studio (${docs.length})` },
            { id: "intelligence", label: `4. Workspace Intelligence (${workspaceTools.length})` },
            { id: "personality", label: "5. Personality & Instructions" },
            { id: "memory", label: `6. Conversation Memory (${memories.length})` },
            { id: "usage", label: `7. Usage & Performance (${usageLogs.length})` },
            { id: "diagnostics", label: `8. Diagnostics & Logs (${diagnosticLogs.length})` },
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

      {/* TAB 1: AI ENGINE */}
      {activeTab === "engine" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {providers.map((item) => {
              const badge = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.not_configured;
              return (
                <button
                  key={item.provider_key}
                  type="button"
                  onClick={() => selectProvider(item.provider_key)}
                  className={`rounded-[12px] border p-4 text-left transition-colors ${
                    selectedProviderKey === item.provider_key
                      ? "border-accent bg-accent-soft/40"
                      : "border-rule bg-surface hover:border-rule-strong"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink">{item.display_name}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-accent">
                        {item.provider_key === "google_gemini"
                          ? "Primary Engine (@google/genai)"
                          : item.provider_key === "groq_ai"
                            ? "Optional Admin Backup"
                            : "Paid Admin Opt-In Only"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-[7px] border px-2 py-0.5 text-[10.5px] font-semibold ${badge.tone}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-0.5 text-[11.5px] text-muted">
                    <p>
                      Key:{" "}
                      <span className="font-mono text-ink">
                        {item.masked_key || "Not Set"}
                      </span>
                    </p>
                    <p>
                      Active Model:{" "}
                      <span className="font-mono text-ink">
                        {item.default_model || "Select after discovery"}
                      </span>
                    </p>
                    {item.last_latency_ms !== null && (
                      <p>
                        Latency: {item.last_latency_ms}ms · Config v{item.config_version}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <SurfaceCard padding="none">
            <SectionHeader
              title={`Manage ${activeProv?.display_name || selectedProviderKey}`}
              subtitle="API keys are AES-256-GCM encrypted at rest and never exposed in browser network payloads or AI prompts."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={discovering}
                    onClick={() => discoverLiveModels(true)}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${discovering ? "animate-spin" : ""}`} />
                    Discover Available Models
                  </Button>
                  {canManage && activeProv?.has_key && selectedProviderKey === "google_gemini" && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingEngine}
                      onClick={() => repairModels()}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Smart Model Repair
                    </Button>
                  )}
                  {canManage && activeProv?.has_key && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={savingEngine}
                      onClick={disconnectKey}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Disconnect Provider
                    </Button>
                  )}
                </div>
              }
            />

            <div className="space-y-4 p-5">
              {!canManage && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-amber/40 bg-amber-soft/40 px-3 py-2 text-[12px] text-amber">
                  <span>
                    Read-only role ({userRole.replace(/_/g, " ")}): Sign in as Team Lead (Deepak) or Ecommerce Manager (Kanish) to edit API keys or model settings.
                  </span>
                  <Link href="/profile" className="font-semibold underline">
                    Switch Account
                  </Link>
                </div>
              )}

              {activeProv?.last_error && (
                <div className="rounded-[9px] border border-crimson/30 bg-crimson-soft/40 px-3 py-2 text-[12px] text-crimson">
                  <strong>Last Error ({activeProv.last_error_code || "ERROR"}):</strong>{" "}
                  {activeProv.last_error}
                </div>
              )}

              {(suggestedReplacement || activeProv?.status === "model_unavailable") && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-amber/40 bg-amber-soft/40 px-3 py-2 text-[12px] text-amber">
                  <span>
                    {suggestedReplacement
                      ? `Model unavailable — verified working replacement ready: ${suggestedReplacement}`
                      : "Active model marked unavailable (HTTP 404). Click to auto-discover, test live, and apply verified replacement across all model configurations."}
                  </span>
                  {canManage && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingEngine}
                      onClick={() => repairModels(suggestedReplacement || undefined)}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Use Recommended Model{suggestedReplacement ? ` (${suggestedReplacement})` : ""}
                    </Button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="text-[12px] font-medium text-ink">
                    {activeProv?.has_key
                      ? `Replace API Key (Current: ${activeProv.masked_key})`
                      : `Paste API Key (${selectedProviderKey})`}
                  </label>
                  <div className="relative mt-1">
                    <input
                      name={`ai-api-key-${selectedProviderKey}`}
                      autoComplete="new-password"
                      spellCheck={false}
                      type={showKey ? "text" : "password"}
                      disabled={!canManage}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={
                        activeProv?.has_key
                          ? `${activeProv.masked_key} (paste new key to replace)`
                          : selectedProviderKey === "google_gemini"
                            ? "AIza... from aistudio.google.com"
                            : selectedProviderKey === "groq_ai"
                              ? "gsk_... Groq backup key"
                              : "sk-... OpenAI key"
                      }
                      className="h-10 w-full rounded-[9px] border border-rule bg-surface pl-3 pr-9 text-[13px] text-ink outline-none focus:border-accent disabled:opacity-60"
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

                <div className="sm:col-span-6 flex flex-wrap items-end gap-2">
                  {canManage && (
                    <>
                      <Button
                        variant="primary"
                        size="md"
                        disabled={savingEngine || (!apiKeyInput.trim() && !activeProv?.has_key)}
                        onClick={() =>
                          saveProvider({
                            verifyLive: true,
                            testStreaming: true,
                            testFunctionCalling: true,
                            testMultimodal: true,
                            testEmbeddings: true,
                          })
                        }
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {savingEngine ? "Testing Live…" : "Save & Test Real Generation"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        disabled={savingEngine || !apiKeyInput.trim()}
                        onClick={() => saveProvider({ verifyLive: false })}
                      >
                        Save Only
                      </Button>
                      {activeProv?.has_key && (
                        <Button
                          variant="subtle"
                          size="md"
                          disabled={savingEngine}
                          onClick={() =>
                            saveProvider({
                              action: "test_capabilities",
                              verifyLive: true,
                              testStreaming: true,
                              testFunctionCalling: true,
                              testMultimodal: true,
                              testEmbeddings: true,
                            })
                          }
                        >
                          <Play className="h-3.5 w-3.5" />
                          Validate All Capabilities
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {(capabilityStatus || Object.keys(activeProv?.capabilities_summary || {}).length > 0) && (
                <div className="flex flex-wrap gap-3 rounded-[9px] border border-emerald/30 bg-emerald-soft/30 px-3 py-2 text-[12px] text-ink">
                  <span>
                    Text Generation:{" "}
                    {activeProv?.capabilities_summary?.text_generation || capabilityStatus
                      ? "Verified"
                      : "Untested"}
                  </span>
                  <span>
                    Streaming:{" "}
                    {capabilityStatus?.streamingOk ?? activeProv?.capabilities_summary?.streaming
                      ? "Verified"
                      : "Untested/Failed"}
                  </span>
                  <span>
                    Function Calling:{" "}
                    {capabilityStatus?.functionCallingOk ??
                    activeProv?.capabilities_summary?.function_calling
                      ? "Verified"
                      : "Untested/Failed"}
                  </span>
                  <span>
                    Multimodal:{" "}
                    {capabilityStatus?.multimodalOk ?? activeProv?.capabilities_summary?.multimodal
                      ? "Verified"
                      : "Untested/Failed"}
                  </span>
                  <span>
                    Embeddings:{" "}
                    {capabilityStatus?.embeddingsOk ?? activeProv?.capabilities_summary?.embeddings
                      ? "Verified"
                      : "Not Configured/Unavailable"}
                  </span>
                </div>
              )}

              {/* Role-Specific Model Configuration (Zero hardcoded defaults) */}
              <div className="grid grid-cols-1 gap-3 border-t border-rule pt-4 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  {
                    label: "Default Conversation Model",
                    val: defaultModelInput,
                    set: setDefaultModelInput,
                    options:
                      selectedProviderKey === "google_gemini"
                        ? geminiChatModels.filter((m) => m.verification_status !== "unavailable")
                        : activeProv?.discovered_models || [],
                    placeholder: "Select discovered chat model",
                  },
                  {
                    label: "Fast Conversation Model",
                    val: fastModelInput,
                    set: setFastModelInput,
                    options:
                      selectedProviderKey === "google_gemini"
                        ? geminiChatModels.filter((m) => m.verification_status !== "unavailable")
                        : activeProv?.discovered_models || [],
                    placeholder: "Select fast model",
                  },
                  {
                    label: "Advanced Analysis Model",
                    val: analysisModelInput,
                    set: setAnalysisModelInput,
                    options:
                      selectedProviderKey === "google_gemini"
                        ? geminiChatModels.filter((m) => m.verification_status !== "unavailable")
                        : activeProv?.discovered_models || [],
                    placeholder: "Select analysis model",
                  },
                  {
                    label: "Multimodal Model",
                    val: multimodalModelInput,
                    set: setMultimodalModelInput,
                    options:
                      selectedProviderKey === "google_gemini"
                        ? geminiChatModels.filter(
                            (m) => m.capabilities.multimodal && m.verification_status !== "unavailable"
                          )
                        : activeProv?.discovered_models || [],
                    placeholder: "Select multimodal model",
                  },
                  {
                    label: "Embedding Model",
                    val: embeddingModelInput,
                    set: setEmbeddingModelInput,
                    options:
                      selectedProviderKey === "google_gemini"
                        ? geminiEmbedModels.filter((m) => m.verification_status !== "unavailable")
                        : [],
                    placeholder: "Select embedding model",
                  },
                ].map((field) => (
                  <div key={field.label}>
                    <label className="text-[11.5px] font-medium text-muted">{field.label}</label>
                    {field.options.length > 0 ? (
                      <select
                        disabled={!canManage}
                        value={field.val}
                        onChange={(e) => field.set(e.target.value)}
                        className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2 text-[12px] text-ink"
                      >
                        <option value="">-- Select Model --</option>
                        {field.val &&
                          !field.options.some((o) => o.id === field.val) && (
                            <option value={field.val}>
                              {field.val} (
                              {(activeProv?.unavailable_models || []).includes(field.val)
                                ? "Unavailable 404"
                                : "Custom/Untested"}
                              )
                            </option>
                          )}
                        {field.options.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id}{" "}
                            {m.verification_status === "verified"
                              ? "✓ Verified"
                              : "(Discovered)"}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled={!canManage}
                        value={field.val}
                        onChange={(e) => field.set(e.target.value)}
                        placeholder={field.placeholder}
                        className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12px] text-ink"
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Discovered vs Verified vs Unavailable Capability Matrix */}
              {(activeProv?.discovered_models || []).length > 0 && (
                <div className="rounded-[10px] border border-rule bg-panel/30 p-3">
                  <p className="mb-2 text-[11.5px] font-semibold text-ink">
                    Live Discovered Models ({activeProv!.discovered_models.length}) · Discovery is distinct from Tested Verification
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeProv!.discovered_models.slice(0, 18).map((m) => {
                      const isUnavail = m.verification_status === "unavailable";
                      const isVer = m.verification_status === "verified";
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isUnavail}
                          onClick={() =>
                            m.capabilities.embeddings
                              ? setEmbeddingModelInput(m.id)
                              : setDefaultModelInput(m.id)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[11px] ${
                            isUnavail
                              ? "cursor-not-allowed border-crimson/30 bg-crimson-soft/30 text-crimson line-through opacity-75"
                              : isVer
                                ? "border-emerald/40 bg-emerald-soft/30 text-ink hover:border-accent"
                                : "border-rule bg-surface text-ink hover:border-accent"
                          }`}
                        >
                          <span className="font-mono font-semibold">{m.id}</span>
                          <span
                            className={`rounded px-1 text-[9.5px] font-semibold uppercase ${
                              isUnavail
                                ? "text-crimson"
                                : isVer
                                  ? "text-emerald"
                                  : "text-muted"
                            }`}
                          >
                            {isUnavail ? "404 Unavailable" : isVer ? "Verified" : "Discovered"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Governance, Backups (OFF by default) & Separate Privacy Controls */}
              <div className="grid grid-cols-1 gap-3 border-t border-rule pt-4 sm:grid-cols-2 lg:grid-cols-5 text-[12px]">
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_groq_backup}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, allow_groq_backup: e.target.checked }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Optional Groq Backup (OFF Default)
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_paid_fallback}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, allow_paid_fallback: e.target.checked }))
                    }
                    className="h-4 w-4 accent-crimson"
                  />
                  Authorize Paid OpenAI Fallback
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_external_analytics_sharing}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        allow_external_analytics_sharing: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Share Aggregated Business Analytics
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.allow_external_pii_sharing}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        allow_external_pii_sharing: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-crimson"
                  />
                  Share External Customer PII (OFF Default)
                </label>
                <label className="flex items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={profile.web_grounding_enabled}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        web_grounding_enabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Optional Google Search Grounding
                </label>
              </div>

              {canManage && (
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={savingTraining}
                    onClick={() => saveTraining(profile)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Routing &amp; Privacy Governance
                  </Button>
                </div>
              )}
            </div>
          </SurfaceCard>

          {/* Real-Time AI Diagnostics Panel */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Real-Time AI Diagnostics Panel"
              subtitle="Live resolved provider, verified model slots, HTTP 404 unavailable blocklist, and latest execution traces"
              action={
                <Button variant="subtle" size="sm" onClick={() => discoverLiveModels(true)}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Live Status
                </Button>
              }
            />
            <div className="space-y-3 p-5 text-[12px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[9px] border border-rule bg-panel/40 p-3">
                  <p className="text-[11px] text-muted">Active Primary Provider</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {geminiView?.display_name || "Google Gemini"}
                  </p>
                  <p className="text-[11px] text-accent">
                    Status: {(STATUS_BADGE_MAP[geminiView?.status || "not_configured"]?.label)} (v{geminiView?.config_version || 1})
                  </p>
                </div>
                <div className="rounded-[9px] border border-rule bg-panel/40 p-3">
                  <p className="text-[11px] text-muted">Chat &amp; Analysis Models</p>
                  <p className="mt-0.5 font-mono text-[11.5px] text-ink">
                    Default: {geminiView?.default_model || "—"}
                  </p>
                  <p className="font-mono text-[11.5px] text-muted">
                    Analysis: {geminiView?.analysis_model || "—"}
                  </p>
                </div>
                <div className="rounded-[9px] border border-rule bg-panel/40 p-3">
                  <p className="text-[11px] text-muted">Embeddings &amp; Multimodal</p>
                  <p className="mt-0.5 font-mono text-[11.5px] text-ink">
                    Embed: {geminiView?.embedding_model || "Local Hybrid"}
                  </p>
                  <p className="font-mono text-[11.5px] text-muted">
                    Multimodal: {geminiView?.multimodal_model || "—"}
                  </p>
                </div>
                <div className="rounded-[9px] border border-rule bg-panel/40 p-3">
                  <p className="text-[11px] text-muted">Unavailable Blacklist (HTTP 404)</p>
                  <p className="mt-0.5 font-mono text-[11.5px] text-crimson">
                    {(geminiView?.unavailable_models || []).length > 0
                      ? geminiView!.unavailable_models.join(", ")
                      : "None blocked"}
                  </p>
                </div>
              </div>

              {diagnosticLogs.slice(0, 3).length > 0 && (
                <div className="space-y-1.5 border-t border-rule pt-3">
                  <p className="text-[11px] font-semibold uppercase text-muted">
                    Latest Real Requests
                  </p>
                  {diagnosticLogs.slice(0, 3).map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-rule bg-panel/30 px-3 py-1.5 text-[11.5px]"
                    >
                      <span className="font-mono text-ink">
                        {d.provider}/{d.model} · {d.latency_ms}ms · {d.tool_calls_count} tools
                      </span>
                      <span className={d.request_status === "ok" ? "text-emerald font-semibold" : "text-crimson font-semibold"}>
                        {d.request_status}
                        {d.sanitized_error ? ` — ${d.sanitized_error.slice(0, 80)}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 2: MODEL PLAYGROUND */}
      {activeTab === "playground" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Live Gemini Model Playground"
            subtitle="Test general conversation, Tamil/Tanglish, function calling, knowledge retrieval, or invalid model error handling directly."
          />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Hi Greeting", prompt: "Hi! Introduce yourself naturally.", tools: false },
                { label: "General Knowledge", prompt: "What is the difference between RAM and VRAM?", tools: false },
                { label: "Tamil / Tanglish", prompt: "Macha iniku namma orders epdi poguthu?", tools: true },
                { label: "Today Orders (IST)", prompt: "Give me today's orders summary in IST.", tools: true },
                { label: "Function Calling Analysis", prompt: "Why are today's orders delayed? Check orders, attendance, and tasks.", tools: true },
                { label: "Policy Knowledge RAG", prompt: "What is our company policy on silk saree exchanges?", tools: true },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => void runPlaygroundTest(preset.prompt, preset.tools)}
                  className="rounded-[8px] border border-rule bg-panel/60 px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-accent"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="text-[11.5px] font-medium text-muted">Test Prompt</label>
                <input
                  value={pgPrompt}
                  onChange={(e) => setPgPrompt(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11.5px] font-medium text-muted">
                  Model Override (Optional Test)
                </label>
                <input
                  value={pgModelOverride}
                  onChange={(e) => setPgModelOverride(e.target.value)}
                  placeholder={geminiView?.default_model || "Use saved default model"}
                  className="mt-1 h-10 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
              </div>
              <div className="flex items-end gap-2 sm:col-span-3">
                <label className="flex items-center gap-1.5 text-[11.5px] text-ink">
                  <input
                    type="checkbox"
                    checked={pgForceTools}
                    onChange={(e) => setPgForceTools(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Force Tools
                </label>
                <Button
                  variant="primary"
                  size="md"
                  className="flex-1"
                  disabled={pgRunning}
                  onClick={() => void runPlaygroundTest()}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  {pgRunning ? "Running…" : "Run Test"}
                </Button>
              </div>
            </div>

            {pgResult && (
              <div className="space-y-2.5 rounded-[12px] border border-rule bg-panel/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <span className={pgResult.ok ? "font-semibold text-emerald" : "font-semibold text-crimson"}>
                    {pgResult.engine} · Model: {pgResult.model} · {pgResult.latency_ms}ms
                  </span>
                  <span className="font-mono text-muted">CID: {pgResult.correlation_id}</span>
                </div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                  {pgResult.reply}
                </p>
                {pgResult.tool_calls && pgResult.tool_calls.length > 0 && (
                  <div className="border-t border-rule pt-2 text-[11.5px] text-muted">
                    <strong>Tool Calls:</strong>{" "}
                    {pgResult.tool_calls
                      .map((t) => `${t.name} (${t.duration_ms}ms)`)
                      .join(" · ")}
                  </div>
                )}
              </div>
            )}
          </div>
        </SurfaceCard>
      )}

      {/* TAB 3: KNOWLEDGE STUDIO (4-Layer Architecture & RAG) */}
      {activeTab === "knowledge" && (
        <div className="space-y-4">
          {/* 4 Architecture Layers Overview */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                layer: "Layer A — Core AI Personality",
                desc: "Tone, language adaptability, and operational boundaries.",
                meta: profile.default_personality.replace(/_/g, " "),
              },
              {
                layer: "Layer B — Company Knowledge",
                desc: `${docs.length} indexed docs · ${totalChunks} searchable RAG chunks.`,
                meta: geminiView?.embedding_model || "Hybrid Local Vectors",
              },
              {
                layer: "Layer C — Live Workspace Intel",
                desc: "Dynamic DB & Shopify queries via Gemini Function Calling.",
                meta: `${workspaceModules.length} modules · ${workspaceTools.length} tools`,
              },
              {
                layer: "Layer D — Personal Memory",
                desc: "Per-employee isolated conversations & approved preferences.",
                meta: `${memories.length} memories · ${initialConversations.length} chats`,
              },
            ].map((card) => (
              <SurfaceCard key={card.layer} padding="sm">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                  <Layers className="h-3.5 w-3.5 text-accent" />
                  {card.layer}
                </div>
                <p className="mt-1 text-[11.5px] text-muted">{card.desc}</p>
                <p className="mt-1.5 text-[11px] font-medium text-accent">{card.meta}</p>
              </SurfaceCard>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <SurfaceCard padding="none" className="lg:col-span-5">
              <SectionHeader
                title="Upload & Index Company Knowledge"
                subtitle="Supports manual text, PDF/DOCX/CSV/TXT/MD files, HTTPS URLs, and duplicate hash protection"
              />
              <form onSubmit={ingestKnowledgeDoc} className="space-y-3 p-5">
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "manual", label: "Manual Text", icon: Plus },
                      { id: "file", label: "Upload File", icon: FileUp },
                      { id: "url", label: "Website URL", icon: Globe },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    return (
                      <Button
                        key={m.id}
                        type="button"
                        variant={kbSourceMode === m.id ? "primary" : "subtle"}
                        size="sm"
                        onClick={() => setKbSourceMode(m.id)}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {m.label}
                      </Button>
                    );
                  })}
                </div>

                <div>
                  <label className="text-[11.5px] font-medium text-muted">Collection</label>
                  <select
                    disabled={!canManage}
                    value={kbCollection}
                    onChange={(e) => setKbCollection(e.target.value as KnowledgeCollection)}
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  disabled={!canManage}
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="Title (e.g. Kanchipuram Bridal Silk Policy)"
                  className="h-9.5 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />

                {kbSourceMode === "manual" && (
                  <textarea
                    rows={4}
                    disabled={!canManage}
                    value={kbContent}
                    onChange={(e) => setKbContent(e.target.value)}
                    placeholder="Paste company SOP, shipping terms, textile notes, or branch guidelines…"
                    className="w-full rounded-[9px] border border-rule bg-panel/60 p-3 text-[12.5px] text-ink"
                  />
                )}

                {kbSourceMode === "file" && (
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json,.pdf,.docx"
                    disabled={!canManage}
                    onChange={(e) => setKbFile(e.target.files?.[0] || null)}
                    className="block w-full rounded-[9px] border border-rule bg-panel/60 p-2 text-[12px] text-ink"
                  />
                )}

                {kbSourceMode === "url" && (
                  <input
                    type="url"
                    disabled={!canManage}
                    value={kbUrl}
                    onChange={(e) => setKbUrl(e.target.value)}
                    placeholder="https://your-authorized-site.example/policies"
                    className="h-9.5 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                  />
                )}

                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant="primary" size="md" disabled={savingKb}>
                      <FileUp className="h-3.5 w-3.5" />
                      {savingKb ? "Indexing…" : "Index Knowledge Document"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={savingKb}
                      onClick={() => patchKnowledge({ action: "sync_builtin_rules" })}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sync KC Rules
                    </Button>
                  </div>
                )}
              </form>
            </SurfaceCard>

            <SurfaceCard padding="none" className="lg:col-span-7">
              <SectionHeader
                title={`Indexed Knowledge Documents (${docs.length})`}
                subtitle="Semantic Gemini vectors + keyword scoring with real indexing lifecycle states"
              />
              <div className="space-y-4 p-5">
                <div className="flex gap-2">
                  <input
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    placeholder="Knowledge Playground: enter question to inspect retrieved chunks…"
                    className="h-9 flex-1 rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                  />
                  <Button variant="secondary" size="sm" onClick={testRagRetrieval}>
                    <Search className="h-3.5 w-3.5" />
                    Test Retrieval
                  </Button>
                </div>

                {ragHits.length > 0 && (
                  <div className="space-y-2 rounded-[10px] border border-accent/30 bg-accent-soft/30 p-3">
                    <p className="text-[11px] font-semibold text-accent">
                      Retrieved {ragHits.length} Chunks ({ragMeta?.mode} · {ragMeta?.durationMs}ms):
                    </p>
                    {ragHits.map((h, i) => (
                      <div key={i} className="rounded-[8px] border border-rule bg-surface p-2 text-[11.5px]">
                        <div className="flex justify-between font-semibold text-ink">
                          <span>
                            {h.title} ({h.collection.replace(/_/g, " ")})
                          </span>
                          <span className="text-accent">
                            Score {h.score} · {h.embeddingStatus}
                          </span>
                        </div>
                        <p className="mt-1 text-muted">{h.snippet.slice(0, 180)}…</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
                  {docs.length === 0 ? (
                    <p className="text-[12.5px] text-muted">
                      No custom RAG documents uploaded yet. Click &quot;Sync KC Rules&quot; or upload policies/PDFs on the left.
                    </p>
                  ) : (
                    docs.map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-[10px] border border-rule bg-panel/40 p-3 text-[12px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-ink">{d.title}</p>
                            <span className="rounded bg-emerald-soft px-1.5 py-0.5 text-[10px] font-medium text-emerald capitalize">
                              {d.indexing_status}
                            </span>
                            <span className="rounded bg-panel px-1.5 py-0.5 text-[10px] text-muted">
                              {d.embedding_status || "local_hybrid"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {d.collection.replace(/_/g, " ")} · v{d.version} · {d.chunk_count} chunks ·{" "}
                            {formatIstShort(d.updated_at)}
                          </p>
                        </div>
                        {canManage && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="subtle"
                              size="sm"
                              disabled={savingKb}
                              onClick={() => patchKnowledge({ action: "reindex", id: d.id })}
                            >
                              Re-index
                            </Button>
                            <Button
                              variant="subtle"
                              size="sm"
                              disabled={savingKb}
                              onClick={() =>
                                patchKnowledge({
                                  action: "toggle_active",
                                  id: d.id,
                                  is_active: !d.is_active,
                                })
                              }
                            >
                              {d.is_active ? "Disable" : "Enable"}
                            </Button>
                            <button
                              type="button"
                              onClick={() => removeKnowledgeDoc(d.id)}
                              className="rounded-[7px] border border-rule p-1.5 text-crimson hover:bg-crimson-soft"
                              aria-label="Delete knowledge document"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* TAB 4: WORKSPACE INTELLIGENCE */}
      {activeTab === "intelligence" && (
        <div className="space-y-4">
          {toolTestOutput && (
            <SurfaceCard padding="md">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-ink">
                  Tool Output: <span className="font-mono text-accent">{toolTestOutput.name}</span>{" "}
                  ({toolTestOutput.duration_ms}ms · {toolTestOutput.ok ? "OK" : "Denied/Error"})
                </span>
                <button
                  type="button"
                  onClick={() => setToolTestOutput(null)}
                  className="text-muted hover:text-ink"
                >
                  Close
                </button>
              </div>
              <pre className="mt-2 max-h-60 overflow-auto rounded-[9px] border border-rule bg-panel/60 p-3 text-[11px] text-ink">
                {JSON.stringify(toolTestOutput.data, null, 2)}
              </pre>
            </SurfaceCard>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <SurfaceCard padding="none" className="lg:col-span-7">
              <SectionHeader
                title={`Registered Backend Function Tools (${workspaceTools.length})`}
                subtitle="Every schema is converted into official Gemini FunctionDeclarations with RBAC checks"
              />
              <div className="max-h-[500px] divide-y divide-rule overflow-y-auto">
                {workspaceTools.map((t) => (
                  <div
                    key={t.name}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-ink">{t.name}</p>
                      <p className="text-[11px] text-muted">{t.description}</p>
                      <p className="mt-0.5 text-[10.5px] text-accent">
                        Module: {t.module} · Permission: {t.required_permission}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={testingTool === t.name}
                      onClick={() => runSingleToolTest(t.name)}
                    >
                      <Wrench className="h-3 w-3" />
                      {testingTool === t.name ? "Running…" : "Test Tool"}
                    </Button>
                  </div>
                ))}
              </div>
            </SurfaceCard>

            <SurfaceCard padding="none" className="lg:col-span-5">
              <SectionHeader
                title={`Workspace Intelligence Registry (${workspaceModules.length})`}
                subtitle="Modules permitted for your authenticated role"
              />
              <div className="max-h-[500px] divide-y divide-rule overflow-y-auto">
                {workspaceModules.map((m) => (
                  <div key={m.route} className="px-4 py-2.5 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{m.name}</span>
                      <Link href={m.route} className="font-mono text-[11px] text-accent underline">
                        {m.route}
                      </Link>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">{m.description}</p>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* TAB 5: PERSONALITY & INSTRUCTIONS (Layer A) */}
      {activeTab === "personality" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-5">
            <SectionHeader
              title="Layer A — Personality & Core Instructions"
              subtitle="Auto-adaptive natural style for casual chats and analytical clarity for executives"
              action={
                canManage ? (
                  <div className="flex gap-1.5">
                    <Button variant="subtle" size="sm" onClick={resetDefaults}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingTraining}
                      onClick={() => saveTraining(profile)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </Button>
                  </div>
                ) : null
              }
            />
            <div className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11.5px] font-medium text-muted">Default Personality</label>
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
                    <option value="auto_adaptive">Auto Adaptive (Recommended)</option>
                    <option value="friendly_companion">Friendly Companion</option>
                    <option value="professional_executive">Professional Executive</option>
                    <option value="business_analyst">Business Analyst</option>
                    <option value="marketing_strategist">Marketing Strategist</option>
                    <option value="technical_expert">Technical Expert</option>
                    <option value="creative_partner">Creative Partner</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11.5px] font-medium text-muted">Language Mode</label>
                  <select
                    disabled={!canManage}
                    value={profile.response_language_mode}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        response_language_mode: e.target.value as KcAiTrainingProfile["response_language_mode"],
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
                  >
                    <option value="auto_match">Auto-Match (EN / Tamil / Tanglish / Hindi)</option>
                    <option value="english">English</option>
                    <option value="tamil">Tamil</option>
                    <option value="tanglish">Tanglish</option>
                    <option value="hindi">Hindi</option>
                    <option value="hinglish">Hinglish</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11.5px] font-medium text-muted">System Instructions</label>
                <textarea
                  rows={6}
                  disabled={!canManage}
                  value={profile.brand_persona}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, brand_persona: e.target.value }))
                  }
                  className="mt-1 w-full rounded-[9px] border border-rule bg-panel/60 p-3 text-[12.5px] text-ink"
                />
              </div>

              {canManage && (
                <form onSubmit={addCustomRule} className="space-y-2.5 border-t border-rule pt-3">
                  <p className="text-[12px] font-semibold text-ink">
                    Add Custom KC Business Rule
                  </p>
                  <input
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="Rule Title (e.g. Kanchipuram Silk Weaving Time)"
                    className="h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                  />
                  <select
                    value={newRuleCat}
                    onChange={(e) => setNewRuleCat(e.target.value as AiTrainingModule["category"])}
                    className="h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12px] text-ink"
                  >
                    <option value="custom">Custom Company Knowledge</option>
                    <option value="brand">Brand &amp; Storefront</option>
                    <option value="operations">Order Desk Operations</option>
                    <option value="marketing">Marketing &amp; Channels</option>
                    <option value="team">Team Responsibilities</option>
                    <option value="reporting">Reporting &amp; KPI Rules</option>
                  </select>
                  <textarea
                    rows={3}
                    value={newRuleContent}
                    onChange={(e) => setNewRuleContent(e.target.value)}
                    placeholder="Enter exact business rule or SOP..."
                    className="w-full rounded-[9px] border border-rule bg-panel/60 p-2.5 text-[12.5px] text-ink"
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Train AI Rule
                  </Button>
                </form>
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-7">
            <SectionHeader
              title={`Active KC Business Rules (${profile.modules.length})`}
              subtitle="Pre-trained KC Workspace SOPs included as system context"
            />
            <div className="max-h-[540px] space-y-2.5 overflow-y-auto p-5">
              {profile.modules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-[11px] border border-rule bg-panel/40 p-3.5 text-[12.5px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{mod.title}</p>
                      <span className="text-[10.5px] uppercase text-accent">
                        {mod.category} · {mod.is_builtin ? "Pre-Trained" : "Custom"}
                      </span>
                    </div>
                    {canManage && (
                      <Button
                        variant={mod.enabled ? "primary" : "subtle"}
                        size="sm"
                        onClick={() => {
                          const updated = {
                            ...profile,
                            modules: profile.modules.map((m) =>
                              m.id === mod.id ? { ...m, enabled: !m.enabled } : m
                            ),
                          };
                          setProfile(updated);
                          void saveTraining(updated);
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {mod.enabled ? "Active" : "Muted"}
                      </Button>
                    )}
                  </div>
                  <p className="mt-1.5 text-muted">{mod.content}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 6: CONVERSATION MEMORY (Layer D) */}
      {activeTab === "memory" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard padding="none" className="lg:col-span-6">
            <SectionHeader
              title="Layer D — Your Isolated Long-Term Memories"
              subtitle="Strictly scoped to your authenticated user profile; never leaked across employees"
            />
            <div className="space-y-3 p-5">
              <form onSubmit={saveMemoryRule} className="space-y-2">
                <input
                  value={newMemKey}
                  onChange={(e) => setNewMemKey(e.target.value)}
                  placeholder="Memory Label (e.g. Morning Summary Format)"
                  className="h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
                <input
                  value={newMemContent}
                  onChange={(e) => setNewMemContent(e.target.value)}
                  placeholder="Remembered preference (never operational metrics)"
                  className="h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
                <Button type="submit" variant="primary" size="sm">
                  <BrainCircuit className="h-3.5 w-3.5" />
                  Save Memory
                </Button>
              </form>

              <div className="space-y-2 border-t border-rule pt-3">
                {memories.length === 0 ? (
                  <p className="text-[12px] text-muted">No personal memories stored yet.</p>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 rounded-[9px] border border-rule bg-panel/40 p-2.5 text-[12px]"
                    >
                      <div>
                        <p className="font-semibold text-ink">{m.memory_key}</p>
                        <p className="text-muted">{m.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteMemoryRule(m.id)}
                        className="text-crimson hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard padding="none" className="lg:col-span-6">
            <SectionHeader
              title={`Your Recent AI Conversations (${initialConversations.length})`}
              subtitle="Isolated chat history for continuity across follow-ups"
            />
            <div className="max-h-[420px] divide-y divide-rule overflow-y-auto">
              {initialConversations.length === 0 ? (
                <p className="p-5 text-[12px] text-muted">No saved conversations yet.</p>
              ) : (
                initialConversations.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-5 py-3 text-[12px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{c.title}</p>
                      <p className="text-[11px] text-muted">
                        {c.personality.replace(/_/g, " ")} · {formatIstShort(c.last_message_at)}
                      </p>
                    </div>
                    <Link href="/ai" className="text-[11.5px] font-medium text-accent underline">
                      Open
                    </Link>
                  </div>
                ))
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 7: USAGE & PERFORMANCE */}
      {activeTab === "usage" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SurfaceCard padding="sm">
              <p className="text-[11px] font-medium text-muted">AI Requests</p>
              <p className="mt-1 text-[20px] font-semibold text-ink tabular-nums">
                {usageLogs.length}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11px] font-medium text-muted">Tokens In / Out</p>
              <p className="mt-1 text-[18px] font-semibold text-ink tabular-nums">
                {totalTokensIn.toLocaleString("en-IN")} / {totalTokensOut.toLocaleString("en-IN")}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11px] font-medium text-muted">Avg Latency</p>
              <p className="mt-1 text-[20px] font-semibold text-emerald tabular-nums">
                {avgLatency}ms
              </p>
            </SurfaceCard>
            <SurfaceCard padding="sm">
              <p className="text-[11px] font-medium text-muted">Confirmed Actions</p>
              <p className="mt-1 text-[20px] font-semibold text-accent tabular-nums">
                {initialActionAudits.filter((a) => a.status === "confirmed").length}
              </p>
            </SurfaceCard>
          </div>

          <SurfaceCard padding="none">
            <SectionHeader
              title="Free-Tier Token Budget & Usage Log"
              subtitle="Per-user daily budget protection & cost transparency"
            />
            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-[11.5px] font-medium text-muted">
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
                    className="mt-1 h-9 w-48 rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink tabular-nums"
                  />
                </div>
                {canManage && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={savingTraining}
                    onClick={() => saveTraining(profile)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Budget
                  </Button>
                )}
              </div>

              <div className="max-h-[360px] overflow-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-rule text-[11px] uppercase text-muted">
                    <tr>
                      <th className="pb-2">Time</th>
                      <th className="pb-2">Provider / Model</th>
                      <th className="pb-2">Intent</th>
                      <th className="pb-2">Tools</th>
                      <th className="pb-2">Tokens</th>
                      <th className="pb-2">Latency</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/60">
                    {usageLogs.slice(0, 30).map((u) => (
                      <tr key={u.id}>
                        <td className="py-2 text-muted">{formatIstShort(u.created_at)}</td>
                        <td className="py-2 font-mono text-ink">
                          {u.provider} / {u.model}
                        </td>
                        <td className="py-2 text-muted">{u.intent}</td>
                        <td className="py-2 tabular-nums">{u.tools_count}</td>
                        <td className="py-2 tabular-nums">
                          {u.tokens_in} / {u.tokens_out}
                        </td>
                        <td className="py-2 tabular-nums">{u.latency_ms}ms</td>
                        <td className="py-2 font-medium">{u.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 8: DIAGNOSTICS & LOGS */}
      {activeTab === "diagnostics" && (
        <div className="space-y-4">
          <SurfaceCard padding="none">
            <SectionHeader
              title="AI Request Lifecycle Diagnostics"
              subtitle="Full end-to-end provider, model, correlation ID, tool calls, RAG count, latency, and sanitized error inspector"
              action={
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={loadRawNonAiSnapshot}>
                    <Database className="h-3.5 w-3.5" />
                    Inspect Raw Snapshot (Non-AI)
                  </Button>
                  <Button variant="subtle" size="sm" onClick={() => discoverLiveModels(true)}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                  </Button>
                </div>
              }
            />
            <div className="max-h-[460px] overflow-auto p-5">
              {diagnosticLogs.length === 0 ? (
                <p className="text-[12.5px] text-muted">
                  No AI requests recorded yet. Send a message in /ai or Model Playground to trace its lifecycle here.
                </p>
              ) : (
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-rule text-[11px] uppercase text-muted">
                    <tr>
                      <th className="pb-2">Correlation ID</th>
                      <th className="pb-2">Provider / Model</th>
                      <th className="pb-2">Status</th>
                      <th className="pb-2">Tools / RAG</th>
                      <th className="pb-2">Latency</th>
                      <th className="pb-2">Error / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/60">
                    {diagnosticLogs.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 font-mono text-[11px] text-muted">{d.correlation_id}</td>
                        <td className="py-2 font-mono text-ink">
                          {d.provider} / {d.model}
                        </td>
                        <td className="py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                              d.request_status === "ok"
                                ? "bg-emerald-soft text-emerald"
                                : "bg-crimson-soft text-crimson"
                            }`}
                          >
                            {d.request_status}
                          </span>
                        </td>
                        <td className="py-2 tabular-nums">
                          {d.tool_calls_count} tools / {d.knowledge_hits_count} RAG
                        </td>
                        <td className="py-2 tabular-nums">{d.latency_ms}ms</td>
                        <td className="py-2 text-crimson">
                          {d.sanitized_error ? `${d.error_code || ""}: ${d.sanitized_error}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </SurfaceCard>

          {rawSnapshot && (
            <SurfaceCard padding="md">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-amber">
                  Raw Workspace Data (Non-AI Verified Telemetry Snapshot)
                </span>
                <button
                  type="button"
                  onClick={() => setRawSnapshot(null)}
                  className="text-muted hover:text-ink"
                >
                  Close
                </button>
              </div>
              <pre className="mt-2 max-h-64 overflow-auto rounded-[9px] border border-rule bg-panel/60 p-3 text-[11px] text-ink">
                {JSON.stringify(rawSnapshot, null, 2)}
              </pre>
            </SurfaceCard>
          )}
        </div>
      )}
    </PageTransition>
  );
}
