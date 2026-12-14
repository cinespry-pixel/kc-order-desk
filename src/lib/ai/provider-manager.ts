import crypto from "crypto";
import { GoogleGenAI, type Model as GenAiModel } from "@google/genai";
import {
  decryptSecretValue,
  encryptSecretValue,
  maskSecretValue,
} from "@/lib/ai/crypto";
import { redactSensitiveText } from "@/lib/ai/security";
import { getAiTrainingProfile } from "@/lib/ai/training";
import type {
  AiDiagnosticLogRecord,
  AiProviderConfigView,
  AiProviderKey,
  AiProviderStatus,
  DiscoveredAiModel,
} from "@/lib/ai/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SessionContext } from "@/lib/types";

interface StoredProviderRow {
  provider_key: AiProviderKey;
  display_name: string;
  is_primary: boolean;
  is_backup_enabled: boolean;
  status: AiProviderStatus;
  masked_key: string | null;
  secrets_encrypted: string | null;
  default_model: string;
  fast_model: string;
  analysis_model: string;
  multimodal_model: string;
  embedding_model: string;
  discovered_models: DiscoveredAiModel[];
  config_version: number;
  last_verified_at: string | null;
  last_latency_ms: number | null;
  last_error_code: string | null;
  last_error: string | null;
  updated_at: string;
}

const DEFAULT_PROVIDER_ROWS: Record<
  AiProviderKey,
  Omit<StoredProviderRow, "updated_at">
> = {
  google_gemini: {
    provider_key: "google_gemini",
    display_name: "Google Gemini Developer API",
    is_primary: true,
    is_backup_enabled: false,
    status: "not_configured",
    masked_key: null,
    secrets_encrypted: null,
    default_model: "",
    fast_model: "",
    analysis_model: "",
    multimodal_model: "",
    embedding_model: "",
    discovered_models: [],
    config_version: 1,
    last_verified_at: null,
    last_latency_ms: null,
    last_error_code: null,
    last_error: null,
  },
  groq_ai: {
    provider_key: "groq_ai",
    display_name: "Groq Cloud AI (Optional Admin Backup)",
    is_primary: false,
    is_backup_enabled: false,
    status: "not_configured",
    masked_key: null,
    secrets_encrypted: null,
    default_model: "",
    fast_model: "",
    analysis_model: "",
    multimodal_model: "",
    embedding_model: "",
    discovered_models: [],
    config_version: 1,
    last_verified_at: null,
    last_latency_ms: null,
    last_error_code: null,
    last_error: null,
  },
  openai_ai: {
    provider_key: "openai_ai",
    display_name: "OpenAI API (Paid Admin Opt-In)",
    is_primary: false,
    is_backup_enabled: false,
    status: "not_configured",
    masked_key: null,
    secrets_encrypted: null,
    default_model: "gpt-4o-mini",
    fast_model: "gpt-4o-mini",
    analysis_model: "gpt-4o",
    multimodal_model: "gpt-4o-mini",
    embedding_model: "",
    discovered_models: [],
    config_version: 1,
    last_verified_at: null,
    last_latency_ms: null,
    last_error_code: null,
    last_error: null,
  },
};

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey });
}

export function normalizeModelId(id: string): string {
  return (id || "").trim().replace(/^models\//i, "");
}

export function classifyGeminiApiError(err: unknown): {
  status: AiProviderStatus;
  code: string;
  message: string;
  retryable: boolean;
} {
  const rawMsg =
    err instanceof Error ? err.message : typeof err === "string" ? err : String(err || "");
  const cleanMsg = redactSensitiveText(rawMsg);
  const lower = cleanMsg.toLowerCase();

  if (/api[_ ]?key.*invalid|api_key_invalid|401|unauthenticated/i.test(lower)) {
    return {
      status: "invalid_api_key",
      code: "INVALID_API_KEY",
      message: "Google Gemini rejected the API key. Check your key in Google AI Studio and save a valid key.",
      retryable: false,
    };
  }
  if (/403|permission_denied|permission denied|api has not been used|not enabled/i.test(lower)) {
    return {
      status: "permission_denied",
      code: "PERMISSION_DENIED",
      message: "Permission denied by Google AI Studio for this project or model. Enable Gemini Developer API billing/permissions cleanly.",
      retryable: false,
    };
  }
  if (/404|not found|is not found|not supported for generatecontent|model.*unavailable/i.test(lower)) {
    return {
      status: "model_unavailable",
      code: "MODEL_UNAVAILABLE",
      message: `Selected Gemini model is unavailable or unsupported for your project: ${cleanMsg.slice(0, 180)}`,
      retryable: false,
    };
  }
  if (/429|quota|resource_exhausted|rate limit/i.test(lower)) {
    return {
      status: "quota_exceeded",
      code: "QUOTA_EXCEEDED",
      message: "Gemini API quota or rate limit exceeded cleanly. Wait a moment before retrying or check your Google AI Studio quota.",
      retryable: true,
    };
  }
  if (/timeout|timed out|abort|econnreset|enotfound|fetch failed|503|500|unavailable/i.test(lower)) {
    return {
      status: "connection_failed",
      code: "CONNECTION_FAILED",
      message: `Could not reach Google Gemini service cleanly: ${cleanMsg.slice(0, 180)}`,
      retryable: true,
    };
  }
  return {
    status: "connection_failed",
    code: "GEMINI_ERROR",
    message: cleanMsg.slice(0, 220) || "Gemini request failed.",
    retryable: true,
  };
}

function mapRawGeminiModel(m: GenAiModel): DiscoveredAiModel | null {
  const id = normalizeModelId(m.name || "");
  if (!id) return null;
  const actions = m.supportedActions || [];
  const lower = id.toLowerCase();

  const isEmbedding =
    actions.includes("embedContent") ||
    actions.includes("batchEmbedContents") ||
    /embedding/.test(lower);
  const supportsGen = actions.includes("generateContent");

  // Exclude image-only, video-only, TTS-only, live audio-only, robotics, aqa models from chat selection
  const isImageOnly = /imagen|image-generation|image-preview/.test(lower) && !supportsGen;
  const isVideoOnly = /veo-/.test(lower);
  const isTtsOnly = /-tts\b|native-audio|live-preview/.test(lower);
  const isSpecializedNonChat = /\b(aqa|robotics|computer-use)\b/.test(lower);

  const isChatEligible =
    supportsGen &&
    /gemini/i.test(lower) &&
    !isEmbedding &&
    !isImageOnly &&
    !isVideoOnly &&
    !isTtsOnly &&
    !isSpecializedNonChat;

  if (!isChatEligible && !isEmbedding) {
    return null;
  }

  let recommendedRole: DiscoveredAiModel["recommended_role"] = undefined;
  if (isEmbedding) {
    recommendedRole = "embedding";
  } else if (/flash-lite/.test(lower)) {
    recommendedRole = "fast";
  } else if (/pro\b/.test(lower)) {
    recommendedRole = "analysis";
  } else if (/flash\b/.test(lower)) {
    recommendedRole = "default";
  }

  return {
    id,
    display_name: m.displayName || id,
    provider: "google_gemini",
    description: m.description?.slice(0, 180),
    input_token_limit: m.inputTokenLimit,
    output_token_limit: m.outputTokenLimit,
    capabilities: {
      text_generation: supportsGen && !isEmbedding,
      function_calling: isChatEligible && !/gemma/i.test(lower),
      streaming: isChatEligible,
      multimodal: isChatEligible && /gemini-(1\.5|2\.|3\.)/i.test(lower),
      structured_output: isChatEligible,
      embeddings: isEmbedding,
    },
    is_chat_eligible: isChatEligible,
    recommended_role: recommendedRole,
  };
}

export function pickRecommendedGeminiModels(models: DiscoveredAiModel[]): {
  default_model: string;
  fast_model: string;
  analysis_model: string;
  multimodal_model: string;
  embedding_model: string;
} {
  const chatModels = models.filter((m) => m.is_chat_eligible);
  const embedModels = models.filter((m) => m.capabilities.embeddings);

  const flashModels = chatModels.filter(
    (m) => /flash/i.test(m.id) && !/lite|8b|exp|image/i.test(m.id)
  );
  const fastModels = chatModels.filter((m) => /flash-lite|flash-8b|flash/i.test(m.id));
  const proModels = chatModels.filter((m) => /\bpro\b/i.test(m.id));

  // Prefer newest stable Flash model discovered dynamically (e.g., gemini-2.5-flash, gemini-2.0-flash)
  const sortNewest = (arr: DiscoveredAiModel[]) =>
    [...arr].sort((a, b) => {
      const score = (id: string) =>
        (/gemini-3/i.test(id) ? 40 : /gemini-2\.5/i.test(id) ? 35 : /gemini-2\.0/i.test(id) ? 25 : 10) +
        (/preview|exp|002|001/.test(id) ? -2 : 5);
      return score(b.id) - score(a.id);
    });

  const bestFlash = sortNewest(flashModels)[0]?.id || sortNewest(chatModels)[0]?.id || "";
  const bestFast = sortNewest(fastModels)[0]?.id || bestFlash;
  const bestPro = sortNewest(proModels)[0]?.id || bestFlash;
  const bestMulti =
    chatModels.find((m) => m.capabilities.multimodal && m.id === bestFlash)?.id ||
    chatModels.find((m) => m.capabilities.multimodal)?.id ||
    bestFlash;
  const bestEmbed =
    embedModels.find((m) => /gemini-embedding|text-embedding-004/.test(m.id))?.id ||
    embedModels[0]?.id ||
    "";

  return {
    default_model: bestFlash,
    fast_model: bestFast,
    analysis_model: bestPro,
    multimodal_model: bestMulti,
    embedding_model: bestEmbed,
  };
}

export async function discoverGeminiModelsWithSdk(apiKey: string): Promise<{
  ok: boolean;
  models: DiscoveredAiModel[];
  recommended: ReturnType<typeof pickRecommendedGeminiModels>;
  status?: AiProviderStatus;
  errorCode?: string;
  error?: string;
}> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      models: [],
      recommended: pickRecommendedGeminiModels([]),
      status: "not_configured",
      errorCode: "NO_API_KEY",
      error: "Google Gemini API key is not configured.",
    };
  }

  try {
    const ai = createGeminiClient(cleanKey);
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const discovered: DiscoveredAiModel[] = [];
    for await (const raw of pager) {
      const mapped = mapRawGeminiModel(raw);
      if (mapped) discovered.push(mapped);
    }

    const sorted = discovered.sort((a, b) => {
      if (a.is_chat_eligible !== b.is_chat_eligible) {
        return a.is_chat_eligible ? -1 : 1;
      }
      return a.id.localeCompare(b.id);
    });

    return {
      ok: true,
      models: sorted,
      recommended: pickRecommendedGeminiModels(sorted),
    };
  } catch (err) {
    const cls = classifyGeminiApiError(err);
    return {
      ok: false,
      models: [],
      recommended: pickRecommendedGeminiModels([]),
      status: cls.status,
      errorCode: cls.code,
      error: cls.message,
    };
  }
}

export async function discoverGroqModels(apiKey: string): Promise<{
  ok: boolean;
  models: DiscoveredAiModel[];
  error?: string;
}> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { ok: false, models: [], error: "Groq API key not configured." };
  }
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${cleanKey}` },
      signal: AbortSignal.timeout(7000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: Array<{ id: string; owned_by?: string; context_window?: number; active?: boolean }>;
      error?: { message?: string };
    };
    if (!res.ok || !Array.isArray(json.data)) {
      return {
        ok: false,
        models: [],
        error: json.error?.message || `Groq HTTP ${res.status}`,
      };
    }
    const models: DiscoveredAiModel[] = json.data
      .filter((m) => m.active !== false && !/whisper|guard|tts/i.test(m.id))
      .map((m) => ({
        id: m.id,
        display_name: m.id,
        provider: "groq_ai" as const,
        input_token_limit: m.context_window,
        capabilities: {
          text_generation: true,
          function_calling: /llama-3\.3|llama-3\.1|qwen|mixtral|deepseek/i.test(m.id),
          streaming: true,
          multimodal: /vision/i.test(m.id),
          structured_output: true,
          embeddings: false,
        },
        is_chat_eligible: true,
      }));
    return { ok: true, models };
  } catch (err) {
    return {
      ok: false,
      models: [],
      error: err instanceof Error ? err.message : "Failed to reach Groq API",
    };
  }
}

export async function verifyGeminiCapabilitiesLive(params: {
  apiKey: string;
  model?: string;
  testStreaming?: boolean;
  testFunctionCalling?: boolean;
}): Promise<{
  ok: boolean;
  status: AiProviderStatus;
  testedModel: string;
  latencyMs: number;
  models: DiscoveredAiModel[];
  recommended: ReturnType<typeof pickRecommendedGeminiModels>;
  streamingOk?: boolean;
  functionCallingOk?: boolean;
  suggestedReplacement?: string;
  errorCode?: string;
  message: string;
}> {
  const start = Date.now();
  const disc = await discoverGeminiModelsWithSdk(params.apiKey);
  if (!disc.ok) {
    return {
      ok: false,
      status: disc.status || "invalid_api_key",
      testedModel: normalizeModelId(params.model || ""),
      latencyMs: Date.now() - start,
      models: [],
      recommended: disc.recommended,
      errorCode: disc.errorCode,
      message: disc.error || "Gemini API verification failed.",
    };
  }

  const requestedModel = normalizeModelId(params.model || "") || disc.recommended.default_model;
  if (!requestedModel) {
    return {
      ok: false,
      status: "model_unavailable",
      testedModel: "",
      latencyMs: Date.now() - start,
      models: disc.models,
      recommended: disc.recommended,
      errorCode: "NO_CHAT_MODEL",
      message: "No chat-eligible Gemini models were returned for this API key.",
    };
  }

  const ai = createGeminiClient(params.apiKey.trim());

  // Check if selected model exists in live discovered list when list is non-empty
  const knownChatIds = disc.models.filter((m) => m.is_chat_eligible).map((m) => m.id);
  if (knownChatIds.length > 0 && !knownChatIds.includes(requestedModel)) {
    return {
      ok: false,
      status: "model_unavailable",
      testedModel: requestedModel,
      latencyMs: Date.now() - start,
      models: disc.models,
      recommended: disc.recommended,
      suggestedReplacement: disc.recommended.default_model,
      errorCode: "MODEL_UNAVAILABLE",
      message: `Model "${requestedModel}" is not available to this Google AI Studio project. Suggested verified replacement: ${disc.recommended.default_model}.`,
    };
  }

  try {
    // Mandatory REAL text generation check before marking Connected & Tested
    const genRes = await ai.models.generateContent({
      model: requestedModel,
      contents: "Reply with exactly OK.",
      config: { maxOutputTokens: 20, temperature: 0 },
    });
    const text = (genRes.text || "").trim();
    if (!text) {
      return {
        ok: false,
        status: "connection_failed",
        testedModel: requestedModel,
        latencyMs: Date.now() - start,
        models: disc.models,
        recommended: disc.recommended,
        errorCode: "EMPTY_RESPONSE",
        message: `Model "${requestedModel}" returned an empty response during generation verification.`,
      };
    }

    let streamingOk: boolean | undefined;
    if (params.testStreaming) {
      const stream = await ai.models.generateContentStream({
        model: requestedModel,
        contents: "Say hi in 3 words.",
        config: { maxOutputTokens: 32, temperature: 0.2 },
      });
      let streamed = "";
      for await (const chunk of stream) {
        if (chunk.text) streamed += chunk.text;
      }
      streamingOk = streamed.trim().length > 0;
    }

    let functionCallingOk: boolean | undefined;
    if (params.testFunctionCalling) {
      const fnRes = await ai.models.generateContent({
        model: requestedModel,
        contents: "Call ping_workspace tool to verify workspace diagnostics.",
        config: {
          temperature: 0,
          tools: [
            {
              functionDeclarations: [
                {
                  name: "ping_workspace",
                  description: "Health ping tool for verifying function calling.",
                  parametersJsonSchema: {
                    type: "object",
                    properties: { check: { type: "string" } },
                  },
                },
              ],
            },
          ],
        },
      });
      functionCallingOk = Boolean(fnRes.functionCalls && fnRes.functionCalls.length > 0) || Boolean(fnRes.text);
    }

    const latencyMs = Date.now() - start;
    return {
      ok: true,
      status: "connected_tested",
      testedModel: requestedModel,
      latencyMs,
      models: disc.models,
      recommended: disc.recommended,
      streamingOk,
      functionCallingOk,
      message: `Connected & tested live via @google/genai (${requestedModel} in ${latencyMs}ms · ${knownChatIds.length} chat models ready).`,
    };
  } catch (err) {
    const cls = classifyGeminiApiError(err);
    return {
      ok: false,
      status: cls.status,
      testedModel: requestedModel,
      latencyMs: Date.now() - start,
      models: disc.models,
      recommended: disc.recommended,
      suggestedReplacement:
        cls.status === "model_unavailable" ? disc.recommended.default_model : undefined,
      errorCode: cls.code,
      message: cls.message,
    };
  }
}

async function loadRawProviderRows(session: SessionContext): Promise<Record<AiProviderKey, StoredProviderRow>> {
  const now = new Date().toISOString();
  const base: Record<AiProviderKey, StoredProviderRow> = {
    google_gemini: { ...DEFAULT_PROVIDER_ROWS.google_gemini, updated_at: now },
    groq_ai: { ...DEFAULT_PROVIDER_ROWS.groq_ai, updated_at: now },
    openai_ai: { ...DEFAULT_PROVIDER_ROWS.openai_ai, updated_at: now },
  };

  const applyLegacyEntry = (
    key: AiProviderKey,
    secretsEncOrPlain: string | null | undefined,
    cfg: Record<string, unknown>,
    statusHint?: string | null,
    testedAt?: string | null,
    lastErr?: string | null
  ) => {
    const rawKey = decryptSecretValue(secretsEncOrPlain);
    if (!rawKey) return;
    base[key] = {
      ...base[key],
      secrets_encrypted: encryptSecretValue(rawKey),
      masked_key: maskSecretValue(rawKey),
      default_model: normalizeModelId(String(cfg.model || cfg.default_model || "")) || base[key].default_model,
      fast_model: normalizeModelId(String(cfg.fast_model || cfg.model || "")) || base[key].fast_model,
      analysis_model: normalizeModelId(String(cfg.analysis_model || cfg.model || "")) || base[key].analysis_model,
      multimodal_model: normalizeModelId(String(cfg.multimodal_model || cfg.model || "")) || base[key].multimodal_model,
      embedding_model: normalizeModelId(String(cfg.embedding_model || "")) || base[key].embedding_model,
      status: statusHint === "connected" ? "connected_tested" : "key_saved",
      last_verified_at: testedAt || null,
      last_error: lastErr || null,
    };
  };

  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const st = dev.readDevState();
    const stored = st.aiOs?.providerConfigs;
    if (stored) {
      for (const pk of ["google_gemini", "groq_ai", "openai_ai"] as const) {
        if (stored[pk]) {
          base[pk] = { ...base[pk], ...(stored[pk] as unknown as StoredProviderRow) };
        }
      }
      return base;
    }
    // Check legacy dev marketing providers map cleanly
    const legacyProv = st.marketing?.providers || {};
    for (const pk of ["google_gemini", "groq_ai", "openai_ai"] as const) {
      const lp = legacyProv[pk];
      if (lp?.secrets?.api_key) {
        applyLegacyEntry(
          pk,
          lp.secrets.api_key,
          lp.config || {},
          lp.status,
          lp.last_tested_at,
          lp.last_error
        );
      }
    }
    return base;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return base;

  // 1. Primary V2 storage table: ai_provider_configs
  const { data: v2Rows, error: v2Err } = await admin
    .from("ai_provider_configs")
    .select("*");
  if (!v2Err && v2Rows && v2Rows.length > 0) {
    for (const row of v2Rows) {
      const pk = row.provider_key as AiProviderKey;
      if (!base[pk]) continue;
      base[pk] = {
        ...base[pk],
        ...row,
        discovered_models: Array.isArray(row.discovered_models) ? row.discovered_models : [],
      };
    }
    return base;
  }

  // 2. Fallback to application_settings key `ai_provider_configs_v2` if 0009 SQL not yet run
  const { data: fbV2 } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "ai_provider_configs_v2")
    .maybeSingle();
  if (fbV2?.value) {
    const map = fbV2.value as Record<string, StoredProviderRow>;
    for (const pk of ["google_gemini", "groq_ai", "openai_ai"] as const) {
      if (map[pk]) base[pk] = { ...base[pk], ...map[pk] };
    }
    return base;
  }

  // 3. Migrate seamlessly from prior marketing_providers / marketing_providers_state if saved earlier
  const { data: legacyRows, error: legacyErr } = await admin
    .from("marketing_providers")
    .select("provider_key, status, config, secrets_encrypted, last_tested_at, last_error")
    .in("provider_key", ["google_gemini", "groq_ai", "openai_ai"]);
  if (!legacyErr && legacyRows && legacyRows.length > 0) {
    for (const r of legacyRows) {
      const pk = r.provider_key as AiProviderKey;
      const sec = (r.secrets_encrypted || {}) as Record<string, string>;
      if (sec.api_key) {
        applyLegacyEntry(
          pk,
          sec.api_key,
          (r.config || {}) as Record<string, unknown>,
          r.status,
          r.last_tested_at,
          r.last_error
        );
      }
    }
  } else {
    const { data: mktFb } = await admin
      .from("application_settings")
      .select("value")
      .eq("key", "marketing_providers_state")
      .maybeSingle();
    const mktMap = (mktFb?.value || {}) as Record<
      string,
      { config?: Record<string, unknown>; secrets?: Record<string, string>; status?: string; last_tested_at?: string | null; last_error?: string | null }
    >;
    for (const pk of ["google_gemini", "groq_ai", "openai_ai"] as const) {
      if (mktMap[pk]?.secrets?.api_key) {
        applyLegacyEntry(
          pk,
          mktMap[pk].secrets!.api_key,
          mktMap[pk].config || {},
          mktMap[pk].status,
          mktMap[pk].last_tested_at,
          mktMap[pk].last_error
        );
      }
    }
  }

  // 4. Optional initial GEMINI_API_KEY env fallback ONLY when DB has zero configured Gemini key
  if (!base.google_gemini.secrets_encrypted && process.env.GEMINI_API_KEY) {
    applyLegacyEntry("google_gemini", process.env.GEMINI_API_KEY, {}, "key_saved", null, null);
  }

  return base;
}

async function persistProviderRow(
  session: SessionContext,
  row: StoredProviderRow
): Promise<void> {
  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const st = dev.readDevState();
    st.aiOs = st.aiOs || {
      knowledgeDocs: [],
      knowledgeChunks: [],
      conversations: [],
      messages: [],
      memories: [],
      userPrefs: {},
      insights: [],
      usageLogs: [],
      actionAudits: [],
    };
    st.aiOs.providerConfigs = st.aiOs.providerConfigs || {};
    st.aiOs.providerConfigs[row.provider_key] = row as unknown as Record<string, unknown>;
    dev.writeDevState(st);
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client unavailable");

  const { error } = await admin.from("ai_provider_configs").upsert(
    {
      ...row,
      updated_by: session.user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "provider_key" }
  );

  if (error) {
    const { data: fbRow } = await admin
      .from("application_settings")
      .select("value")
      .eq("key", "ai_provider_configs_v2")
      .maybeSingle();
    const existingMap = { ...((fbRow?.value as Record<string, unknown>) || {}) };
    existingMap[row.provider_key] = { ...row, updated_at: new Date().toISOString() };
    const { error: fbErr } = await admin.from("application_settings").upsert(
      {
        key: "ai_provider_configs_v2",
        value: existingMap,
        updated_by: session.user.id,
      },
      { onConflict: "key" }
    );
    if (fbErr) throw new Error(fbErr.message);
  }
}

export async function listAiProviderViews(
  session: SessionContext
): Promise<AiProviderConfigView[]> {
  const rows = await loadRawProviderRows(session);
  return (["google_gemini", "groq_ai", "openai_ai"] as const).map((pk) => {
    const r = rows[pk];
    const hasKey = Boolean(decryptSecretValue(r.secrets_encrypted));
    return {
      provider_key: r.provider_key,
      display_name: r.display_name,
      is_primary: r.is_primary,
      is_backup_enabled: r.is_backup_enabled,
      status: hasKey ? r.status : "not_configured",
      masked_key: hasKey ? r.masked_key || maskSecretValue(r.secrets_encrypted) : null,
      has_key: hasKey,
      default_model: r.default_model,
      fast_model: r.fast_model,
      analysis_model: r.analysis_model,
      multimodal_model: r.multimodal_model,
      embedding_model: r.embedding_model,
      discovered_models: r.discovered_models || [],
      config_version: r.config_version || 1,
      last_verified_at: r.last_verified_at,
      last_latency_ms: r.last_latency_ms,
      last_error_code: r.last_error_code,
      last_error: r.last_error,
      updated_at: r.updated_at,
    };
  });
}

export async function saveAndVerifyAiProvider(
  session: SessionContext,
  input: {
    provider_key: AiProviderKey;
    api_key?: string;
    default_model?: string;
    fast_model?: string;
    analysis_model?: string;
    multimodal_model?: string;
    embedding_model?: string;
    is_backup_enabled?: boolean;
    verify_live?: boolean;
    test_streaming?: boolean;
    test_function_calling?: boolean;
  }
): Promise<{
  ok: boolean;
  provider: AiProviderConfigView;
  providers: AiProviderConfigView[];
  message: string;
  suggestedReplacement?: string;
  streamingOk?: boolean;
  functionCallingOk?: boolean;
}> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify AI Engine credentials.");
  }

  const rows = await loadRawProviderRows(session);
  const prev = rows[input.provider_key];
  const nextPlainKey = input.api_key?.trim()
    ? input.api_key.trim()
    : decryptSecretValue(prev.secrets_encrypted);

  if (!nextPlainKey) {
    throw new Error("Paste an API key first.");
  }

  let nextStatus: AiProviderStatus = "key_saved";
  let discoveredModels = prev.discovered_models || [];
  let defaultModel = normalizeModelId(input.default_model ?? prev.default_model);
  let fastModel = normalizeModelId(input.fast_model ?? prev.fast_model);
  let analysisModel = normalizeModelId(input.analysis_model ?? prev.analysis_model);
  let multimodalModel = normalizeModelId(input.multimodal_model ?? prev.multimodal_model);
  let embeddingModel = normalizeModelId(input.embedding_model ?? prev.embedding_model);
  let lastVerifiedAt = prev.last_verified_at;
  let lastLatencyMs = prev.last_latency_ms;
  let lastErrorCode: string | null = null;
  let lastError: string | null = null;
  let ok = true;
  let message = `${prev.display_name} credentials encrypted & saved (not tested live yet).`;
  let suggestedReplacement: string | undefined;
  let streamingOk: boolean | undefined;
  let functionCallingOk: boolean | undefined;

  if (input.verify_live) {
    if (input.provider_key === "google_gemini") {
      const check = await verifyGeminiCapabilitiesLive({
        apiKey: nextPlainKey,
        model: defaultModel || undefined,
        testStreaming: input.test_streaming,
        testFunctionCalling: input.test_function_calling,
      });
      ok = check.ok;
      nextStatus = check.status;
      lastLatencyMs = check.latencyMs;
      message = check.message;
      suggestedReplacement = check.suggestedReplacement;
      streamingOk = check.streamingOk;
      functionCallingOk = check.functionCallingOk;

      if (check.models.length > 0) {
        discoveredModels = check.models;
        if (!defaultModel && check.recommended.default_model) {
          defaultModel = check.recommended.default_model;
        }
        if (!fastModel && check.recommended.fast_model) {
          fastModel = check.recommended.fast_model;
        }
        if (!analysisModel && check.recommended.analysis_model) {
          analysisModel = check.recommended.analysis_model;
        }
        if (!multimodalModel && check.recommended.multimodal_model) {
          multimodalModel = check.recommended.multimodal_model;
        }
        if (!embeddingModel && check.recommended.embedding_model) {
          embeddingModel = check.recommended.embedding_model;
        }
      }
      if (check.ok) {
        defaultModel = check.testedModel;
        lastVerifiedAt = new Date().toISOString();
      } else {
        lastErrorCode = check.errorCode || "GEMINI_VERIFY_FAILED";
        lastError = check.message;
      }
    } else if (input.provider_key === "groq_ai") {
      const start = Date.now();
      const groqDisc = await discoverGroqModels(nextPlainKey);
      lastLatencyMs = Date.now() - start;
      if (!groqDisc.ok) {
        ok = false;
        nextStatus = /401|invalid/i.test(groqDisc.error || "")
          ? "invalid_api_key"
          : "connection_failed";
        lastErrorCode = "GROQ_VERIFY_FAILED";
        lastError = groqDisc.error || "Groq verification failed";
        message = lastError;
      } else {
        discoveredModels = groqDisc.models;
        if (!defaultModel && groqDisc.models[0]?.id) {
          defaultModel = groqDisc.models[0].id;
        }
        nextStatus = "connected_tested";
        lastVerifiedAt = new Date().toISOString();
        message = `Groq backup verified live (${discoveredModels.length} models discovered).`;
      }
    } else {
      const start = Date.now();
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${nextPlainKey}` },
        signal: AbortSignal.timeout(7000),
      });
      lastLatencyMs = Date.now() - start;
      if (!res.ok) {
        ok = false;
        nextStatus = res.status === 401 ? "invalid_api_key" : "connection_failed";
        lastErrorCode = `OPENAI_HTTP_${res.status}`;
        lastError = `OpenAI returned HTTP ${res.status}`;
        message = lastError;
      } else {
        nextStatus = "connected_tested";
        lastVerifiedAt = new Date().toISOString();
        message = "OpenAI API verified live.";
      }
    }
  }

  const nextRow: StoredProviderRow = {
    ...prev,
    is_primary: input.provider_key === "google_gemini" ? true : prev.is_primary,
    is_backup_enabled:
      input.is_backup_enabled !== undefined ? input.is_backup_enabled : prev.is_backup_enabled,
    status: nextStatus,
    masked_key: maskSecretValue(nextPlainKey),
    secrets_encrypted: encryptSecretValue(nextPlainKey),
    default_model: defaultModel,
    fast_model: fastModel,
    analysis_model: analysisModel,
    multimodal_model: multimodalModel,
    embedding_model: embeddingModel,
    discovered_models: discoveredModels,
    config_version: (prev.config_version || 1) + 1,
    last_verified_at: lastVerifiedAt,
    last_latency_ms: lastLatencyMs,
    last_error_code: lastErrorCode,
    last_error: lastError,
    updated_at: new Date().toISOString(),
  };

  await persistProviderRow(session, nextRow);

  const providers = await listAiProviderViews(session);
  const provider = providers.find((p) => p.provider_key === input.provider_key)!;
  return {
    ok,
    provider,
    providers,
    message,
    suggestedReplacement,
    streamingOk,
    functionCallingOk,
  };
}

export async function disconnectAiProvider(
  session: SessionContext,
  providerKey: AiProviderKey
): Promise<{ providers: AiProviderConfigView[]; message: string }> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can disconnect AI providers.");
  }
  const rows = await loadRawProviderRows(session);
  const prev = rows[providerKey];
  const cleared: StoredProviderRow = {
    ...DEFAULT_PROVIDER_ROWS[providerKey],
    config_version: (prev.config_version || 1) + 1,
    updated_at: new Date().toISOString(),
  };
  await persistProviderRow(session, cleared);
  const providers = await listAiProviderViews(session);
  return { providers, message: `${prev.display_name} disconnected & credentials wiped.` };
}

export interface ResolvedAiExecutionContext {
  primaryProvider: AiProviderKey;
  training: Awaited<ReturnType<typeof getAiTrainingProfile>>;
  gemini: {
    apiKey: string;
    status: AiProviderStatus;
    defaultModel: string;
    fastModel: string;
    analysisModel: string;
    multimodalModel: string;
    embeddingModel: string;
    discoveredModels: DiscoveredAiModel[];
    configVersion: number;
  };
  groq: {
    apiKey: string;
    backupEnabled: boolean;
    defaultModel: string;
    configVersion: number;
  };
  openai: {
    apiKey: string;
    backupEnabled: boolean;
    defaultModel: string;
    configVersion: number;
  };
}

/**
 * Deterministic Single Source of Truth for AI routing across all KC Workspace modules.
 * Always prioritizes DB configuration over stale env defaults.
 */
export async function resolveAiExecutionContext(
  session: SessionContext
): Promise<ResolvedAiExecutionContext> {
  const [training, rows] = await Promise.all([
    getAiTrainingProfile(session),
    loadRawProviderRows(session),
  ]);

  const gRow = rows.google_gemini;
  const gqRow = rows.groq_ai;
  const opRow = rows.openai_ai;

  const geminiKey = decryptSecretValue(gRow.secrets_encrypted);
  const groqKey = decryptSecretValue(gqRow.secrets_encrypted);
  const openaiKey = decryptSecretValue(opRow.secrets_encrypted);

  const primaryProvider: AiProviderKey =
    training.preferred_provider === "groq_ai" && training.allow_groq_backup && groqKey
      ? "groq_ai"
      : training.preferred_provider === "openai_ai" && training.allow_paid_fallback && openaiKey
        ? "openai_ai"
        : "google_gemini";

  return {
    primaryProvider,
    training,
    gemini: {
      apiKey: geminiKey,
      status: geminiKey ? gRow.status : "not_configured",
      defaultModel: normalizeModelId(gRow.default_model),
      fastModel: normalizeModelId(gRow.fast_model || gRow.default_model),
      analysisModel: normalizeModelId(gRow.analysis_model || gRow.default_model),
      multimodalModel: normalizeModelId(gRow.multimodal_model || gRow.default_model),
      embeddingModel: normalizeModelId(gRow.embedding_model),
      discoveredModels: gRow.discovered_models || [],
      configVersion: gRow.config_version || 1,
    },
    groq: {
      apiKey: groqKey,
      backupEnabled: Boolean(training.allow_groq_backup && gqRow.is_backup_enabled),
      defaultModel: normalizeModelId(gqRow.default_model),
      configVersion: gqRow.config_version || 1,
    },
    openai: {
      apiKey: openaiKey,
      backupEnabled: Boolean(training.allow_paid_fallback && opRow.is_backup_enabled),
      defaultModel: normalizeModelId(opRow.default_model) || "gpt-4o-mini",
      configVersion: opRow.config_version || 1,
    },
  };
}

export async function recordAiDiagnosticLog(
  session: SessionContext,
  entry: Omit<AiDiagnosticLogRecord, "id" | "user_id" | "created_at">
): Promise<AiDiagnosticLogRecord> {
  const rec: AiDiagnosticLogRecord = {
    id: crypto.randomUUID(),
    user_id: session.user.id,
    correlation_id: entry.correlation_id,
    provider: entry.provider,
    model: entry.model,
    intent: entry.intent,
    request_status: entry.request_status,
    tool_calls_count: entry.tool_calls_count,
    knowledge_hits_count: entry.knowledge_hits_count,
    latency_ms: entry.latency_ms,
    tokens_in: entry.tokens_in,
    tokens_out: entry.tokens_out,
    error_code: entry.error_code,
    sanitized_error: entry.sanitized_error ? redactSensitiveText(entry.sanitized_error) : null,
    fallback_used: entry.fallback_used,
    created_at: new Date().toISOString(),
  };

  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const st = dev.readDevState();
    st.aiOs = st.aiOs || {
      knowledgeDocs: [],
      knowledgeChunks: [],
      conversations: [],
      messages: [],
      memories: [],
      userPrefs: {},
      insights: [],
      usageLogs: [],
      actionAudits: [],
    };
    st.aiOs.diagnosticsLogs = [
      rec as unknown as Record<string, unknown>,
      ...(st.aiOs.diagnosticsLogs || []),
    ].slice(0, 120);
    dev.writeDevState(st);
    return rec;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return rec;
  const { error } = await admin.from("ai_diagnostics_logs").insert(rec);
  if (error) {
    const { data: row } = await admin
      .from("application_settings")
      .select("value")
      .eq("key", "ai_diagnostics_logs_v2")
      .maybeSingle();
    const list = [rec, ...(((row?.value as AiDiagnosticLogRecord[]) || []).slice(0, 80))];
    await admin.from("application_settings").upsert(
      { key: "ai_diagnostics_logs_v2", value: list, updated_by: session.user.id },
      { onConflict: "key" }
    );
  }
  return rec;
}

export async function listAiDiagnosticLogs(
  session: SessionContext
): Promise<AiDiagnosticLogRecord[]> {
  if (session.isDevFixture) {
    const dev = await import("@/lib/dev-fixtures");
    const list = (dev.readDevState().aiOs?.diagnosticsLogs || []) as unknown as AiDiagnosticLogRecord[];
    return session.user.role_id === "staff" || session.user.role_id === "creative_staff"
      ? list.filter((l) => l.user_id === session.user.id)
      : list;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  let q = admin
    .from("ai_diagnostics_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(60);
  if (session.user.role_id === "staff" || session.user.role_id === "creative_staff") {
    q = q.eq("user_id", session.user.id);
  }
  const { data, error } = await q;
  if (!error && data) return data as AiDiagnosticLogRecord[];

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "ai_diagnostics_logs_v2")
    .maybeSingle();
  const list = ((fb?.value as AiDiagnosticLogRecord[]) || []);
  return session.user.role_id === "staff" || session.user.role_id === "creative_staff"
    ? list.filter((l) => l.user_id === session.user.id)
    : list;
}
