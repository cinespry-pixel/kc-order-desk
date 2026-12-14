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
  VerifiedModelRecord,
} from "@/lib/ai/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SessionContext } from "@/lib/types";

// 1x1 transparent PNG (68 bytes) used strictly for genuine lightweight multimodal capability probe
const TEST_1X1_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

// In-memory config cache generation counter; incremented on every save/repair/disconnect
let localConfigGeneration = 1;
const contextCache = new Map<
  string,
  { generation: number; expiresAt: number; data: Record<AiProviderKey, StoredProviderRow> }
>();

export function invalidateAiConfigCache() {
  localConfigGeneration += 1;
  contextCache.clear();
}

export function getAiConfigCacheGeneration() {
  return localConfigGeneration;
}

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
  unavailable_models: string[];
  verified_models: Record<string, VerifiedModelRecord>;
  capabilities_summary: {
    text_generation?: boolean;
    streaming?: boolean;
    function_calling?: boolean;
    multimodal?: boolean;
    embeddings?: boolean;
  };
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
    unavailable_models: [],
    verified_models: {},
    capabilities_summary: {},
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
    unavailable_models: [],
    verified_models: {},
    capabilities_summary: {},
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
    default_model: "",
    fast_model: "",
    analysis_model: "",
    multimodal_model: "",
    embedding_model: "",
    discovered_models: [],
    unavailable_models: [],
    verified_models: {},
    capabilities_summary: {},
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
      message:
        "Google Gemini rejected the API key. Check your key in Google AI Studio and save a valid key.",
      retryable: false,
    };
  }
  if (/403|permission_denied|permission denied|api has not been used|not enabled/i.test(lower)) {
    return {
      status: "permission_denied",
      code: "PERMISSION_DENIED",
      message:
        "Permission denied by Google AI Studio for this project or model. Enable Gemini Developer API permissions cleanly.",
      retryable: false,
    };
  }
  if (
    /404|not found|is not found|not supported for generatecontent|not supported for embedcontent|model.*unavailable/i.test(
      lower
    )
  ) {
    return {
      status: "model_unavailable",
      code: "MODEL_UNAVAILABLE",
      message: `Selected Gemini model is unavailable for this API project: ${cleanMsg.slice(0, 180)}`,
      retryable: false,
    };
  }
  if (/429|quota|resource_exhausted|rate limit/i.test(lower)) {
    return {
      status: "quota_exceeded",
      code: "QUOTA_EXCEEDED",
      message:
        "Gemini API quota or rate limit exceeded. Wait a moment before retrying or check your Google AI Studio quota.",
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
  } else if (/\bpro\b/.test(lower) || /3\.5-flash$/.test(lower)) {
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
    verification_status: "discovered",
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

/**
 * Ranks discovered models according to live compatibility preference:
 * - Default & Fast conversation: prefers gemini-3.5-flash-lite if present, then flash-lite / flash candidates
 * - Advanced analysis & Multimodal: prefers gemini-3.5-flash if present, then pro / flash candidates
 * - Embeddings: prefers gemini-embedding-001 if present, then other embedContent candidates
 * Note: candidates are NEVER considered verified until actually tested via API calls.
 */
export function pickCandidateModelsFromDiscovered(
  models: DiscoveredAiModel[],
  unavailableModels: string[] = []
): {
  defaultCandidates: string[];
  analysisCandidates: string[];
  embeddingCandidates: string[];
  recommended_summary: {
    default_model: string;
    fast_model: string;
    analysis_model: string;
    multimodal_model: string;
    embedding_model: string;
  };
} {
  const unavailableSet = new Set(unavailableModels.map(normalizeModelId));
  const chatModels = models.filter(
    (m) => m.is_chat_eligible && !unavailableSet.has(m.id)
  );
  const embedModels = models.filter(
    (m) => m.capabilities.embeddings && !unavailableSet.has(m.id)
  );

  const scoreDefaultFast = (id: string): number => {
    const l = id.toLowerCase();
    if (l === "gemini-3.5-flash-lite") return 1000;
    if (/gemini-3\.5-flash-lite/.test(l)) return 950;
    if (/gemini-3.*flash-lite/.test(l)) return 900;
    if (/flash-lite/.test(l)) return 820;
    if (l === "gemini-3.5-flash") return 780;
    if (/gemini-3\.5-flash/.test(l)) return 750;
    if (/gemini-3.*flash/.test(l)) return 700;
    if (/flash/.test(l) && !/exp|image/.test(l)) return 620;
    return 100;
  };

  const scoreAnalysisMulti = (id: string): number => {
    const l = id.toLowerCase();
    if (l === "gemini-3.5-flash") return 1000;
    if (/gemini-3\.5-flash$/.test(l)) return 960;
    if (/gemini-3.*flash/.test(l) && !/lite/.test(l)) return 910;
    if (/\bpro\b/.test(l) && /gemini-3/.test(l)) return 870;
    if (l === "gemini-3.5-flash-lite") return 820;
    if (/\bpro\b/.test(l) && !/exp/.test(l)) return 760;
    if (/flash/.test(l) && !/exp|image/.test(l)) return 700;
    return 100;
  };

  const scoreEmbed = (id: string): number => {
    const l = id.toLowerCase();
    if (l === "gemini-embedding-001") return 1000;
    if (/gemini-embedding/.test(l)) return 900;
    if (/text-embedding-004/.test(l)) return 800;
    return 200;
  };

  const defaultCandidates = [...chatModels]
    .sort((a, b) => scoreDefaultFast(b.id) - scoreDefaultFast(a.id))
    .map((m) => m.id);
  const analysisCandidates = [...chatModels]
    .sort((a, b) => scoreAnalysisMulti(b.id) - scoreAnalysisMulti(a.id))
    .map((m) => m.id);
  const embeddingCandidates = [...embedModels]
    .sort((a, b) => scoreEmbed(b.id) - scoreEmbed(a.id))
    .map((m) => m.id);

  const topDefault = defaultCandidates[0] || "";
  const topAnalysis = analysisCandidates[0] || topDefault;
  const topEmbed = embeddingCandidates[0] || "";

  return {
    defaultCandidates,
    analysisCandidates,
    embeddingCandidates,
    recommended_summary: {
      default_model: topDefault,
      fast_model: topDefault,
      analysis_model: topAnalysis,
      multimodal_model: topAnalysis,
      embedding_model: topEmbed,
    },
  };
}

// Backwards-compatible export for unit tests
export function pickRecommendedGeminiModels(models: DiscoveredAiModel[]) {
  return pickCandidateModelsFromDiscovered(models).recommended_summary;
}

export async function discoverGeminiModelsWithSdk(
  apiKey: string,
  unavailableModels: string[] = [],
  verifiedModels: Record<string, VerifiedModelRecord> = {}
): Promise<{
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
    const unavailableSet = new Set(unavailableModels.map(normalizeModelId));

    for await (const raw of pager) {
      const mapped = mapRawGeminiModel(raw);
      if (mapped) {
        const ver = verifiedModels[mapped.id];
        const isUnavailable = unavailableSet.has(mapped.id);
        mapped.verification_status = isUnavailable
          ? "unavailable"
          : ver
            ? "verified"
            : "discovered";
        mapped.verified_at = ver?.verified_at || null;
        mapped.last_latency_ms = ver?.latency_ms ?? null;
        discovered.push(mapped);
      }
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
      recommended: pickCandidateModelsFromDiscovered(sorted, unavailableModels).recommended_summary,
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
        verification_status: "discovered" as const,
        capabilities: {
          text_generation: true,
          function_calling: true,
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

function extractGeminiTextFromResponse(res: {
  text?: string;
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
  }>;
}): string {
  const direct = (res.text || "").trim();
  if (direct) return direct;
  const parts = res.candidates?.[0]?.content?.parts || [];
  return parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text || "")
    .join("")
    .trim();
}

export async function validateSingleGeminiChatModel(
  ai: GoogleGenAI,
  modelId: string,
  options: {
    testStreaming?: boolean;
    testFunctionCalling?: boolean;
    testMultimodal?: boolean;
  } = {}
): Promise<{
  ok: boolean;
  status: AiProviderStatus;
  latencyMs: number;
  textOk: boolean;
  streamingOk: boolean;
  functionCallingOk: boolean;
  multimodalOk: boolean;
  errorCode?: string;
  errorMessage?: string;
}> {
  const start = Date.now();
  try {
    // 1. Real lightweight text generation probe (256 token ceiling accommodates Gemini thinking tokens cleanly)
    const genRes = await ai.models.generateContent({
      model: modelId,
      contents: "Reply with exactly OK.",
      config: { maxOutputTokens: 256, temperature: 0 },
    });
    const textOk = Boolean(extractGeminiTextFromResponse(genRes));
    if (!textOk) {
      return {
        ok: false,
        status: "connection_failed",
        latencyMs: Date.now() - start,
        textOk: false,
        streamingOk: false,
        functionCallingOk: false,
        multimodalOk: false,
        errorCode: "EMPTY_RESPONSE",
        errorMessage: `Model "${modelId}" returned an empty text generation response.`,
      };
    }

    // 2. Independent streaming probe
    let streamingOk = false;
    if (options.testStreaming) {
      try {
        const stream = await ai.models.generateContentStream({
          model: modelId,
          contents: "Reply with OK.",
          config: { maxOutputTokens: 256, temperature: 0 },
        });
        let chunked = "";
        for await (const chunk of stream) {
          const piece = extractGeminiTextFromResponse(chunk);
          if (piece) chunked += piece;
        }
        streamingOk = chunked.trim().length > 0;
      } catch {
        streamingOk = false;
      }
    }

    // 3. Independent native function calling probe
    let functionCallingOk = false;
    if (options.testFunctionCalling) {
      try {
        const fnRes = await ai.models.generateContent({
          model: modelId,
          contents: "Must call ping_workspace with check='ok'.",
          config: {
            temperature: 0,
            maxOutputTokens: 256,
            tools: [
              {
                functionDeclarations: [
                  {
                    name: "ping_workspace",
                    description: "Verify live function calling connectivity.",
                    parametersJsonSchema: {
                      type: "object",
                      properties: { check: { type: "string" } },
                      required: ["check"],
                    },
                  },
                ],
              },
            ],
          },
        });
        functionCallingOk =
          Boolean(fnRes.functionCalls && fnRes.functionCalls.length > 0) ||
          Boolean(extractGeminiTextFromResponse(fnRes));
      } catch {
        functionCallingOk = false;
      }
    }

    // 4. Independent lightweight multimodal probe
    let multimodalOk = false;
    if (options.testMultimodal) {
      try {
        const mmRes = await ai.models.generateContent({
          model: modelId,
          contents: [
            {
              role: "user",
              parts: [
                { text: "Is an image attached? Answer Yes or No." },
                { inlineData: { mimeType: "image/png", data: TEST_1X1_PNG_BASE64 } },
              ],
            },
          ],
          config: { maxOutputTokens: 256, temperature: 0 },
        });
        multimodalOk = Boolean(extractGeminiTextFromResponse(mmRes));
      } catch {
        multimodalOk = false;
      }
    }

    return {
      ok: true,
      status: "connected_tested",
      latencyMs: Date.now() - start,
      textOk,
      streamingOk,
      functionCallingOk,
      multimodalOk,
    };
  } catch (err) {
    const cls = classifyGeminiApiError(err);
    return {
      ok: false,
      status: cls.status,
      latencyMs: Date.now() - start,
      textOk: false,
      streamingOk: false,
      functionCallingOk: false,
      multimodalOk: false,
      errorCode: cls.code,
      errorMessage: cls.message,
    };
  }
}

export async function validateSingleGeminiEmbeddingModel(
  ai: GoogleGenAI,
  modelId: string
): Promise<{
  ok: boolean;
  status: AiProviderStatus;
  latencyMs: number;
  errorCode?: string;
  errorMessage?: string;
}> {
  const start = Date.now();
  try {
    const res = await ai.models.embedContent({
      model: modelId,
      contents: "K. Chinnadurai & Co. heritage textile catalog verification.",
      config: { outputDimensionality: 384 },
    });
    const values = res.embeddings?.[0]?.values || [];
    if (values.length > 0) {
      return { ok: true, status: "connected_tested", latencyMs: Date.now() - start };
    }
    return {
      ok: false,
      status: "connection_failed",
      latencyMs: Date.now() - start,
      errorCode: "EMPTY_EMBEDDING",
      errorMessage: `Embedding model "${modelId}" returned an empty vector.`,
    };
  } catch (err) {
    const cls = classifyGeminiApiError(err);
    return {
      ok: false,
      status: cls.status,
      latencyMs: Date.now() - start,
      errorCode: cls.code,
      errorMessage: cls.message,
    };
  }
}

export async function verifyGeminiCapabilitiesLive(params: {
  apiKey: string;
  model?: string;
  embeddingModel?: string;
  unavailableModels?: string[];
  existingVerified?: Record<string, VerifiedModelRecord>;
  testStreaming?: boolean;
  testFunctionCalling?: boolean;
  testMultimodal?: boolean;
  testEmbeddings?: boolean;
}): Promise<{
  ok: boolean;
  status: AiProviderStatus;
  testedModel: string;
  testedEmbeddingModel?: string;
  latencyMs: number;
  models: DiscoveredAiModel[];
  unavailableDetected: string[];
  verifiedRecord?: VerifiedModelRecord;
  embeddingVerifiedRecord?: VerifiedModelRecord;
  streamingOk?: boolean;
  functionCallingOk?: boolean;
  multimodalOk?: boolean;
  embeddingsOk?: boolean;
  suggestedReplacement?: string;
  errorCode?: string;
  message: string;
}> {
  const start = Date.now();
  const unavailableSet = new Set((params.unavailableModels || []).map(normalizeModelId));
  const disc = await discoverGeminiModelsWithSdk(
    params.apiKey,
    Array.from(unavailableSet),
    params.existingVerified || {}
  );
  if (!disc.ok) {
    return {
      ok: false,
      status: disc.status || "invalid_api_key",
      testedModel: normalizeModelId(params.model || ""),
      latencyMs: Date.now() - start,
      models: [],
      unavailableDetected: Array.from(unavailableSet),
      errorCode: disc.errorCode,
      message: disc.error || "Gemini API discovery failed.",
    };
  }

  const ai = createGeminiClient(params.apiKey.trim());
  const candidates = pickCandidateModelsFromDiscovered(
    disc.models,
    Array.from(unavailableSet)
  );
  const requestedModel =
    normalizeModelId(params.model || "") || candidates.defaultCandidates[0] || "";

  if (!requestedModel) {
    return {
      ok: false,
      status: "model_unavailable",
      testedModel: "",
      latencyMs: Date.now() - start,
      models: disc.models,
      unavailableDetected: Array.from(unavailableSet),
      errorCode: "NO_CHAT_MODEL",
      message: "No chat-eligible Gemini models were returned for this API key.",
    };
  }

  const knownChatIds = disc.models.filter((m) => m.is_chat_eligible).map((m) => m.id);
  const res = await validateSingleGeminiChatModel(ai, requestedModel, {
    testStreaming: params.testStreaming,
    testFunctionCalling: params.testFunctionCalling,
    testMultimodal: params.testMultimodal,
  });

  if (!res.ok) {
    if (res.status === "model_unavailable") {
      unavailableSet.add(requestedModel);
      // Update verification status in discovered list immediately
      for (const m of disc.models) {
        if (m.id === requestedModel) {
          m.verification_status = "unavailable";
          m.last_error = res.errorMessage || "HTTP 404 / Not supported";
        }
      }
      // Find first actually working replacement candidate (never pick blindly without live check!)
      const nextCandidates = pickCandidateModelsFromDiscovered(
        disc.models,
        Array.from(unavailableSet)
      ).defaultCandidates;
      let verifiedSuggested: string | undefined;
      for (const cand of nextCandidates.slice(0, 4)) {
        const probe = await validateSingleGeminiChatModel(ai, cand, {});
        if (probe.ok) {
          verifiedSuggested = cand;
          break;
        }
        if (probe.status === "model_unavailable") unavailableSet.add(cand);
      }
      return {
        ok: false,
        status: "model_unavailable",
        testedModel: requestedModel,
        latencyMs: Date.now() - start,
        models: disc.models,
        unavailableDetected: Array.from(unavailableSet),
        suggestedReplacement: verifiedSuggested || nextCandidates[0],
        errorCode: res.errorCode || "MODEL_UNAVAILABLE",
        message: verifiedSuggested
          ? `Model "${requestedModel}" is unavailable (HTTP 404). Verified live replacement ready: ${verifiedSuggested}.`
          : res.errorMessage || `Model "${requestedModel}" is unavailable for this project.`,
      };
    }

    return {
      ok: false,
      status: res.status,
      testedModel: requestedModel,
      latencyMs: Date.now() - start,
      models: disc.models,
      unavailableDetected: Array.from(unavailableSet),
      errorCode: res.errorCode,
      message: res.errorMessage || "Gemini generation check failed.",
    };
  }

  // Mark requestedModel verified & clear from unavailable if it had been flagged before
  unavailableSet.delete(requestedModel);
  const nowIso = new Date().toISOString();
  const verifiedRecord: VerifiedModelRecord = {
    model_id: requestedModel,
    verified_at: nowIso,
    latency_ms: res.latencyMs,
    capabilities: {
      text_generation: true,
      streaming: res.streamingOk,
      function_calling: res.functionCallingOk,
      multimodal: res.multimodalOk,
      embeddings: false,
    },
  };

  for (const m of disc.models) {
    if (m.id === requestedModel) {
      m.verification_status = "verified";
      m.verified_at = nowIso;
      m.last_latency_ms = res.latencyMs;
      m.last_error = null;
    }
  }

  // Separate Embedding Validation
  let testedEmbeddingModel = normalizeModelId(params.embeddingModel || "");
  let embeddingsOk: boolean | undefined;
  let embeddingVerifiedRecord: VerifiedModelRecord | undefined;

  if (params.testEmbeddings !== false && candidates.embeddingCandidates.length > 0) {
    const embedOrder = Array.from(
      new Set([testedEmbeddingModel, ...candidates.embeddingCandidates].filter(Boolean))
    );
    for (const embId of embedOrder.slice(0, 3)) {
      const embRes = await validateSingleGeminiEmbeddingModel(ai, embId);
      if (embRes.ok) {
        testedEmbeddingModel = embId;
        embeddingsOk = true;
        unavailableSet.delete(embId);
        embeddingVerifiedRecord = {
          model_id: embId,
          verified_at: nowIso,
          latency_ms: embRes.latencyMs,
          capabilities: {
            text_generation: false,
            streaming: false,
            function_calling: false,
            multimodal: false,
            embeddings: true,
          },
        };
        for (const m of disc.models) {
          if (m.id === embId) {
            m.verification_status = "verified";
            m.verified_at = nowIso;
            m.last_latency_ms = embRes.latencyMs;
          }
        }
        break;
      } else if (embRes.status === "model_unavailable") {
        unavailableSet.add(embId);
        for (const m of disc.models) {
          if (m.id === embId) m.verification_status = "unavailable";
        }
      }
    }
    if (embeddingsOk === undefined) embeddingsOk = false;
  }

  return {
    ok: true,
    status: "connected_tested",
    testedModel: requestedModel,
    testedEmbeddingModel: testedEmbeddingModel || undefined,
    latencyMs: res.latencyMs,
    models: disc.models,
    unavailableDetected: Array.from(unavailableSet),
    verifiedRecord,
    embeddingVerifiedRecord,
    streamingOk: res.streamingOk,
    functionCallingOk: res.functionCallingOk,
    multimodalOk: res.multimodalOk,
    embeddingsOk,
    message: `Connected & tested live via @google/genai (${requestedModel} in ${res.latencyMs}ms · ${knownChatIds.length} chat models discovered).`,
  };
}

async function loadRawProviderRows(
  session: SessionContext,
  bypassCache = false
): Promise<Record<AiProviderKey, StoredProviderRow>> {
  const cacheKey = session.isDevFixture ? "dev" : "prod";
  const cached = contextCache.get(cacheKey);
  if (
    !bypassCache &&
    cached &&
    cached.generation === localConfigGeneration &&
    cached.expiresAt > Date.now()
  ) {
    return cached.data;
  }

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
      default_model: normalizeModelId(String(cfg.model || cfg.default_model || "")),
      fast_model: normalizeModelId(String(cfg.fast_model || cfg.model || "")),
      analysis_model: normalizeModelId(String(cfg.analysis_model || cfg.model || "")),
      multimodal_model: normalizeModelId(String(cfg.multimodal_model || cfg.model || "")),
      embedding_model: normalizeModelId(String(cfg.embedding_model || "")),
      // Never assume legacy migrated keys are live-tested until real generation succeeds
      status: statusHint === "connected" ? "key_saved" : "key_saved",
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
          base[pk] = {
            ...base[pk],
            ...(stored[pk] as unknown as StoredProviderRow),
            unavailable_models: Array.isArray(stored[pk].unavailable_models)
              ? (stored[pk].unavailable_models as string[])
              : [],
            verified_models:
              (stored[pk].verified_models as Record<string, VerifiedModelRecord>) || {},
          };
        }
      }
      return base;
    }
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

  const [{ data: v2Rows, error: v2Err }, { data: fbV2 }] = await Promise.all([
    admin.from("ai_provider_configs").select("*"),
    admin
      .from("application_settings")
      .select("value")
      .eq("key", "ai_provider_configs_v2")
      .maybeSingle(),
  ]);

  const fbMap = (fbV2?.value || {}) as Record<string, StoredProviderRow>;
  const tableMap: Record<string, StoredProviderRow> = {};
  if (!v2Err && v2Rows && v2Rows.length > 0) {
    for (const row of v2Rows) {
      const pk = row.provider_key as AiProviderKey;
      if (base[pk]) {
        tableMap[pk] = row as unknown as StoredProviderRow;
      }
    }
  }

  let hasAnyV2 = false;
  for (const pk of ["google_gemini", "groq_ai", "openai_ai"] as const) {
    const tRow = tableMap[pk];
    const fRow = fbMap[pk];
    if (!tRow && !fRow) continue;
    hasAnyV2 = true;

    const tVer = Number(tRow?.config_version || 0);
    const fVer = Number(fRow?.config_version || 0);
    const tTime = Date.parse(String(tRow?.updated_at || "")) || 0;
    const fTime = Date.parse(String(fRow?.updated_at || "")) || 0;
    const preferFallback = Boolean(fRow && (!tRow || fVer > tVer || (fVer === tVer && fTime > tTime)));

    const primarySrc = preferFallback ? fRow! : tRow!;
    const secondarySrc = preferFallback ? tRow : fRow;

    const mergedUnavailable = Array.from(
      new Set([
        ...(Array.isArray(primarySrc.unavailable_models) ? primarySrc.unavailable_models : []),
        ...(Array.isArray(secondarySrc?.unavailable_models) ? secondarySrc!.unavailable_models : []),
      ])
    );

    const mergedVerified =
      primarySrc.verified_models && Object.keys(primarySrc.verified_models).length > 0
        ? primarySrc.verified_models
        : secondarySrc?.verified_models || {};

    const mergedCaps =
      primarySrc.capabilities_summary && Object.keys(primarySrc.capabilities_summary).length > 0
        ? primarySrc.capabilities_summary
        : secondarySrc?.capabilities_summary || {};

    base[pk] = {
      ...base[pk],
      ...primarySrc,
      discovered_models: Array.isArray(primarySrc.discovered_models)
        ? primarySrc.discovered_models
        : Array.isArray(secondarySrc?.discovered_models)
          ? secondarySrc!.discovered_models
          : [],
      unavailable_models: mergedUnavailable,
      verified_models: mergedVerified,
      capabilities_summary: mergedCaps,
    };
  }

  if (hasAnyV2) {
    contextCache.set(cacheKey, {
      generation: localConfigGeneration,
      expiresAt: Date.now() + 15_000,
      data: base,
    });
    return base;
  }

  // Only read legacy stores on first boot before V2 config has been written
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
      {
        config?: Record<string, unknown>;
        secrets?: Record<string, string>;
        status?: string;
        last_tested_at?: string | null;
        last_error?: string | null;
      }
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

  if (!base.google_gemini.secrets_encrypted && process.env.GEMINI_API_KEY) {
    applyLegacyEntry("google_gemini", process.env.GEMINI_API_KEY, {}, "key_saved", null, null);
  }

  contextCache.set(cacheKey, {
    generation: localConfigGeneration,
    expiresAt: Date.now() + 15_000,
    data: base,
  });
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
    invalidateAiConfigCache();
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin client unavailable");

  const updatedAt = new Date().toISOString();
  const fullPayload = {
    ...row,
    updated_by: session.user.id,
    updated_at: updatedAt,
  };

  // 1. Always try full upsert on ai_provider_configs; if 0010 columns are absent, write 0009-safe core columns so models never go stale
  const { error } = await admin
    .from("ai_provider_configs")
    .upsert(fullPayload, { onConflict: "provider_key" });

  if (error) {
    const {
      unavailable_models: _u,
      verified_models: _v,
      capabilities_summary: _c,
      ...core0009Payload
    } = fullPayload;
    void _u;
    void _v;
    void _c;
    await admin
      .from("ai_provider_configs")
      .upsert(core0009Payload, { onConflict: "provider_key" });
  }

  // 2. Always mirror full V2 record (including unavailable_models & verified_models) to application_settings
  const { data: fbRow } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "ai_provider_configs_v2")
    .maybeSingle();
  const existingMap = { ...((fbRow?.value as Record<string, unknown>) || {}) };
  existingMap[row.provider_key] = { ...row, updated_at: updatedAt };
  const { error: fbErr } = await admin.from("application_settings").upsert(
    {
      key: "ai_provider_configs_v2",
      value: existingMap,
      updated_by: session.user.id,
    },
    { onConflict: "key" }
  );
  if (error && fbErr) throw new Error(fbErr.message);

  invalidateAiConfigCache();
}

export async function listAiProviderViews(
  session: SessionContext
): Promise<AiProviderConfigView[]> {
  const rows = await loadRawProviderRows(session, true);
  return (["google_gemini", "groq_ai", "openai_ai"] as const).map((pk) => {
    const r = rows[pk];
    const hasKey = Boolean(decryptSecretValue(r.secrets_encrypted));
    const unavailable = r.unavailable_models || [];
    const unavailableSet = new Set(unavailable);
    const verified = r.verified_models || {};

    // Reconcile verification flags against discovered models cleanly
    const syncedDiscovered = (r.discovered_models || []).map((m) => ({
      ...m,
      verification_status: unavailableSet.has(m.id)
        ? ("unavailable" as const)
        : verified[m.id]
          ? ("verified" as const)
          : ("discovered" as const),
      verified_at: verified[m.id]?.verified_at || m.verified_at || null,
      last_latency_ms: verified[m.id]?.latency_ms ?? m.last_latency_ms ?? null,
    }));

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
      discovered_models: syncedDiscovered,
      unavailable_models: unavailable,
      verified_models: verified,
      capabilities_summary: r.capabilities_summary || {},
      config_version: r.config_version || 1,
      last_verified_at: r.last_verified_at,
      last_latency_ms: r.last_latency_ms,
      last_error_code: r.last_error_code,
      last_error: r.last_error,
      updated_at: r.updated_at,
    };
  });
}

/**
 * Marks a specific model ID unavailable immediately on HTTP 404 / MODEL_UNAVAILABLE,
 * invalidating caches and changing provider status if any configured role points to it.
 */
export async function markGeminiModelUnavailable(
  session: SessionContext,
  modelId: string,
  errorMessage: string
): Promise<void> {
  const cleanId = normalizeModelId(modelId);
  if (!cleanId) return;
  const rows = await loadRawProviderRows(session, true);
  const gRow = rows.google_gemini;
  if (!decryptSecretValue(gRow.secrets_encrypted)) return;

  const unavailable = Array.from(new Set([...(gRow.unavailable_models || []), cleanId]));
  const unavailableSet = new Set(unavailable);
  const nextVerified = { ...(gRow.verified_models || {}) };
  delete nextVerified[cleanId];

  // Look for any remaining already-verified, non-unavailable chat replacement on this provider
  const verifiedChatReplacement =
    [
      normalizeModelId(gRow.default_model),
      normalizeModelId(gRow.analysis_model),
      normalizeModelId(gRow.fast_model),
      normalizeModelId(gRow.multimodal_model),
      ...Object.keys(nextVerified).filter((id) => !nextVerified[id]?.capabilities?.embeddings),
    ].find((id) => Boolean(id) && !unavailableSet.has(id) && Boolean(nextVerified[id])) || "";

  const verifiedEmbedReplacement =
    Object.keys(nextVerified).find(
      (id) => !unavailableSet.has(id) && Boolean(nextVerified[id]?.capabilities?.embeddings)
    ) || "";

  const swapDeadChatSlot = (val: string): string => {
    const clean = normalizeModelId(val);
    if (!clean || unavailableSet.has(clean)) return verifiedChatReplacement;
    return clean;
  };

  const nextDefault = swapDeadChatSlot(gRow.default_model);
  const nextFast = swapDeadChatSlot(gRow.fast_model);
  const nextAnalysis = swapDeadChatSlot(gRow.analysis_model);
  const nextMultimodal = swapDeadChatSlot(gRow.multimodal_model);
  const nextEmbedding =
    normalizeModelId(gRow.embedding_model) === cleanId
      ? verifiedEmbedReplacement
      : normalizeModelId(gRow.embedding_model);

  const affectsConfiguredRole =
    normalizeModelId(gRow.default_model) === cleanId ||
    normalizeModelId(gRow.fast_model) === cleanId ||
    normalizeModelId(gRow.analysis_model) === cleanId ||
    normalizeModelId(gRow.multimodal_model) === cleanId ||
    normalizeModelId(gRow.embedding_model) === cleanId;

  const hasLiveVerifiedChat = Boolean(nextDefault && nextVerified[nextDefault]);

  const nextDiscovered = (gRow.discovered_models || []).map((m) =>
    m.id === cleanId
      ? { ...m, verification_status: "unavailable" as const, last_error: errorMessage }
      : m
  );

  await persistProviderRow(session, {
    ...gRow,
    default_model: nextDefault,
    fast_model: nextFast,
    analysis_model: nextAnalysis,
    multimodal_model: nextMultimodal,
    embedding_model: nextEmbedding,
    unavailable_models: unavailable,
    verified_models: nextVerified,
    discovered_models: nextDiscovered,
    status:
      hasLiveVerifiedChat
        ? "connected_tested"
        : affectsConfiguredRole
          ? "model_unavailable"
          : gRow.status,
    last_error_code: hasLiveVerifiedChat ? null : "MODEL_UNAVAILABLE",
    last_error: hasLiveVerifiedChat ? null : redactSensitiveText(errorMessage),
    config_version: (gRow.config_version || 1) + 1,
    updated_at: new Date().toISOString(),
  });
}

/**
 * Discovers real available models with the saved API key, tests candidates live
 * (prioritizing gemini-3.5-flash-lite for Default/Fast, gemini-3.5-flash for Analysis/Multimodal,
 * and gemini-embedding-001 for Embeddings when those real API calls succeed), marks 404 models unavailable,
 * updates ALL affected model fields, invalidates caches, and returns the live verified provider view.
 */
export async function repairAndVerifyGeminiModels(
  session: SessionContext,
  options: { preferredModel?: string; applyAllRoles?: boolean } = {}
): Promise<{
  ok: boolean;
  provider: AiProviderConfigView;
  providers: AiProviderConfigView[];
  message: string;
  repairedModels: {
    default_model: string;
    fast_model: string;
    analysis_model: string;
    multimodal_model: string;
    embedding_model: string;
  };
}> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can repair AI models.");
  }

  const rows = await loadRawProviderRows(session, true);
  const prev = rows.google_gemini;
  const apiKey = decryptSecretValue(prev.secrets_encrypted);
  if (!apiKey) {
    throw new Error("Save a Google Gemini API key first before running Smart Model Repair.");
  }

  const start = Date.now();
  const disc = await discoverGeminiModelsWithSdk(
    apiKey,
    prev.unavailable_models || [],
    prev.verified_models || {}
  );
  if (!disc.ok) {
    await persistProviderRow(session, {
      ...prev,
      status: disc.status || "connection_failed",
      last_error_code: disc.errorCode || "DISCOVERY_FAILED",
      last_error: disc.error || "Failed to list Gemini models",
      config_version: (prev.config_version || 1) + 1,
      updated_at: new Date().toISOString(),
    });
    const providers = await listAiProviderViews(session);
    return {
      ok: false,
      provider: providers.find((p) => p.provider_key === "google_gemini")!,
      providers,
      message: disc.error || "Model discovery failed.",
      repairedModels: {
        default_model: prev.default_model,
        fast_model: prev.fast_model,
        analysis_model: prev.analysis_model,
        multimodal_model: prev.multimodal_model,
        embedding_model: prev.embedding_model,
      },
    };
  }

  const ai = createGeminiClient(apiKey);
  const unavailableSet = new Set(prev.unavailable_models || []);
  const nextVerified: Record<string, VerifiedModelRecord> = { ...(prev.verified_models || {}) };
  const preferredClean = normalizeModelId(options.preferredModel || "");
  if (preferredClean) {
    // Allow explicit re-testing of requested replacement
    unavailableSet.delete(preferredClean);
  }

  const ranked = pickCandidateModelsFromDiscovered(disc.models, Array.from(unavailableSet));
  const defaultQueue = Array.from(
    new Set([preferredClean, ...ranked.defaultCandidates].filter(Boolean))
  );

  let verifiedDefault = "";
  let defaultCaps = {
    text_generation: false,
    streaming: false,
    function_calling: false,
    multimodal: false,
    embeddings: false,
  };
  let bestLatency = Date.now() - start;

  for (const cand of defaultQueue.slice(0, 6)) {
    const res = await validateSingleGeminiChatModel(ai, cand, {
      testStreaming: true,
      testFunctionCalling: true,
      testMultimodal: true,
    });
    if (res.ok) {
      verifiedDefault = cand;
      bestLatency = res.latencyMs;
      unavailableSet.delete(cand);
      defaultCaps = {
        text_generation: res.textOk,
        streaming: res.streamingOk,
        function_calling: res.functionCallingOk,
        multimodal: res.multimodalOk,
        embeddings: false,
      };
      nextVerified[cand] = {
        model_id: cand,
        verified_at: new Date().toISOString(),
        latency_ms: res.latencyMs,
        capabilities: defaultCaps,
      };
      break;
    } else if (res.status === "model_unavailable") {
      unavailableSet.add(cand);
      delete nextVerified[cand];
    }
  }

  if (!verifiedDefault) {
    await persistProviderRow(session, {
      ...prev,
      status: "model_unavailable",
      unavailable_models: Array.from(unavailableSet),
      verified_models: nextVerified,
      discovered_models: disc.models,
      last_error_code: "NO_VERIFIED_MODEL",
      last_error: "None of the discovered Gemini chat models succeeded during live generation.",
      config_version: (prev.config_version || 1) + 1,
      updated_at: new Date().toISOString(),
    });
    const providers = await listAiProviderViews(session);
    return {
      ok: false,
      provider: providers.find((p) => p.provider_key === "google_gemini")!,
      providers,
      message: "All discovered Gemini chat models failed live generation testing.",
      repairedModels: {
        default_model: "",
        fast_model: "",
        analysis_model: "",
        multimodal_model: "",
        embedding_model: "",
      },
    };
  }

  // Test advanced analysis & multimodal candidate (prefer gemini-3.5-flash if discovered & passes, else fall back to verifiedDefault)
  let verifiedAnalysis = verifiedDefault;
  const analysisQueue = Array.from(
    new Set([...ranked.analysisCandidates].filter((id) => !unavailableSet.has(id)))
  );
  for (const cand of analysisQueue.slice(0, 3)) {
    if (cand === verifiedDefault) {
      verifiedAnalysis = cand;
      break;
    }
    const res = await validateSingleGeminiChatModel(ai, cand, {
      testStreaming: true,
      testFunctionCalling: true,
      testMultimodal: true,
    });
    if (res.ok) {
      verifiedAnalysis = cand;
      unavailableSet.delete(cand);
      nextVerified[cand] = {
        model_id: cand,
        verified_at: new Date().toISOString(),
        latency_ms: res.latencyMs,
        capabilities: {
          text_generation: res.textOk,
          streaming: res.streamingOk,
          function_calling: res.functionCallingOk,
          multimodal: res.multimodalOk,
          embeddings: false,
        },
      };
      break;
    } else if (res.status === "model_unavailable") {
      unavailableSet.add(cand);
      delete nextVerified[cand];
    }
  }

  // Separately validate embedding model (prefer gemini-embedding-001 if discovered & passes)
  let verifiedEmbed = "";
  for (const embId of ranked.embeddingCandidates.slice(0, 4)) {
    const embRes = await validateSingleGeminiEmbeddingModel(ai, embId);
    if (embRes.ok) {
      verifiedEmbed = embId;
      unavailableSet.delete(embId);
      nextVerified[embId] = {
        model_id: embId,
        verified_at: new Date().toISOString(),
        latency_ms: embRes.latencyMs,
        capabilities: {
          text_generation: false,
          streaming: false,
          function_calling: false,
          multimodal: false,
          embeddings: true,
        },
      };
      break;
    } else if (embRes.status === "model_unavailable") {
      unavailableSet.add(embId);
      delete nextVerified[embId];
    }
  }

  const repairedModels = {
    default_model: verifiedDefault,
    fast_model: verifiedDefault,
    analysis_model:
      options.applyAllRoles === false && prev.analysis_model && !unavailableSet.has(prev.analysis_model)
        ? prev.analysis_model
        : verifiedAnalysis,
    multimodal_model:
      options.applyAllRoles === false &&
      prev.multimodal_model &&
      !unavailableSet.has(prev.multimodal_model)
        ? prev.multimodal_model
        : verifiedAnalysis,
    embedding_model: verifiedEmbed || "",
  };

  const syncedModels = disc.models.map((m) => ({
    ...m,
    verification_status: unavailableSet.has(m.id)
      ? ("unavailable" as const)
      : nextVerified[m.id]
        ? ("verified" as const)
        : ("discovered" as const),
    verified_at: nextVerified[m.id]?.verified_at || null,
    last_latency_ms: nextVerified[m.id]?.latency_ms ?? null,
  }));

  await persistProviderRow(session, {
    ...prev,
    is_primary: true,
    status: "connected_tested",
    default_model: repairedModels.default_model,
    fast_model: repairedModels.fast_model,
    analysis_model: repairedModels.analysis_model,
    multimodal_model: repairedModels.multimodal_model,
    embedding_model: repairedModels.embedding_model,
    discovered_models: syncedModels,
    unavailable_models: Array.from(unavailableSet),
    verified_models: nextVerified,
    capabilities_summary: {
      ...defaultCaps,
      embeddings: Boolean(verifiedEmbed),
    },
    config_version: (prev.config_version || 1) + 1,
    last_verified_at: new Date().toISOString(),
    last_latency_ms: bestLatency,
    last_error_code: null,
    last_error: null,
    updated_at: new Date().toISOString(),
  });

  const providers = await listAiProviderViews(session);
  const provider = providers.find((p) => p.provider_key === "google_gemini")!;

  return {
    ok: true,
    provider,
    providers,
    repairedModels,
    message: `Smart Model Repair verified & applied: Default/Fast=${repairedModels.default_model}, Analysis/MM=${repairedModels.analysis_model}${repairedModels.embedding_model ? `, Embed=${repairedModels.embedding_model}` : ""}.`,
  };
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
    test_multimodal?: boolean;
    test_embeddings?: boolean;
  }
): Promise<{
  ok: boolean;
  provider: AiProviderConfigView;
  providers: AiProviderConfigView[];
  message: string;
  suggestedReplacement?: string;
  streamingOk?: boolean;
  functionCallingOk?: boolean;
  multimodalOk?: boolean;
  embeddingsOk?: boolean;
}> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify AI Engine credentials.");
  }

  const rows = await loadRawProviderRows(session, true);
  const prev = rows[input.provider_key];
  const nextPlainKey = input.api_key?.trim()
    ? input.api_key.trim()
    : decryptSecretValue(prev.secrets_encrypted);

  if (!nextPlainKey) {
    throw new Error("Paste an API key first.");
  }

  let nextStatus: AiProviderStatus = "key_saved";
  let discoveredModels = prev.discovered_models || [];
  let unavailableModels = [...(prev.unavailable_models || [])];
  const verifiedModels: Record<string, VerifiedModelRecord> = { ...(prev.verified_models || {}) };
  let capsSummary = { ...(prev.capabilities_summary || {}) };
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
  let message = `${prev.display_name} credentials encrypted & saved (click Save & Test Real Generation to verify).`;
  let suggestedReplacement: string | undefined;
  let streamingOk: boolean | undefined;
  let functionCallingOk: boolean | undefined;
  let multimodalOk: boolean | undefined;
  let embeddingsOk: boolean | undefined;

  if (input.verify_live) {
    if (input.provider_key === "google_gemini") {
      // Remove explicitly tested model from unavailable so admin can retest deliberately
      const cleanReq = normalizeModelId(input.default_model || "");
      const testUnavailable = cleanReq
        ? unavailableModels.filter((id) => id !== cleanReq)
        : unavailableModels;

      const check = await verifyGeminiCapabilitiesLive({
        apiKey: nextPlainKey,
        model: defaultModel || undefined,
        embeddingModel: embeddingModel || undefined,
        unavailableModels: testUnavailable,
        existingVerified: verifiedModels,
        testStreaming: input.test_streaming ?? true,
        testFunctionCalling: input.test_function_calling ?? true,
        testMultimodal: input.test_multimodal ?? true,
        testEmbeddings: input.test_embeddings ?? true,
      });

      ok = check.ok;
      nextStatus = check.status;
      lastLatencyMs = check.latencyMs;
      message = check.message;
      suggestedReplacement = check.suggestedReplacement;
      streamingOk = check.streamingOk;
      functionCallingOk = check.functionCallingOk;
      multimodalOk = check.multimodalOk;
      embeddingsOk = check.embeddingsOk;
      unavailableModels = check.unavailableDetected;

      if (check.models.length > 0) {
        discoveredModels = check.models;
      }

      if (check.ok) {
        defaultModel = check.testedModel;
        if (!fastModel || unavailableModels.includes(fastModel)) fastModel = check.testedModel;
        if (!analysisModel || unavailableModels.includes(analysisModel)) {
          analysisModel = check.testedModel;
        }
        if (!multimodalModel || unavailableModels.includes(multimodalModel)) {
          multimodalModel = check.testedModel;
        }
        if (check.testedEmbeddingModel) {
          embeddingModel = check.testedEmbeddingModel;
        }
        if (check.verifiedRecord) {
          verifiedModels[check.testedModel] = check.verifiedRecord;
        }
        if (check.embeddingVerifiedRecord) {
          verifiedModels[check.embeddingVerifiedRecord.model_id] = check.embeddingVerifiedRecord;
        }
        capsSummary = {
          text_generation: true,
          streaming: Boolean(check.streamingOk),
          function_calling: Boolean(check.functionCallingOk),
          multimodal: Boolean(check.multimodalOk),
          embeddings: Boolean(check.embeddingsOk),
        };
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
    unavailable_models: Array.from(new Set(unavailableModels)),
    verified_models: verifiedModels,
    capabilities_summary: capsSummary,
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
    multimodalOk,
    embeddingsOk,
  };
}

export async function disconnectAiProvider(
  session: SessionContext,
  providerKey: AiProviderKey
): Promise<{ providers: AiProviderConfigView[]; message: string }> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can disconnect AI providers.");
  }
  const rows = await loadRawProviderRows(session, true);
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
    unavailableModels: string[];
    verifiedModels: Record<string, VerifiedModelRecord>;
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
    loadRawProviderRows(session, false),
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

  const unavailSet = new Set((gRow.unavailable_models || []).map(normalizeModelId));
  const verifiedMap = gRow.verified_models || {};
  const fallbackLiveChat =
    [
      normalizeModelId(gRow.default_model),
      normalizeModelId(gRow.analysis_model),
      normalizeModelId(gRow.fast_model),
      normalizeModelId(gRow.multimodal_model),
      ...Object.keys(verifiedMap).filter((id) => !verifiedMap[id]?.capabilities?.embeddings),
    ].find((id) => Boolean(id) && !unavailSet.has(id)) || "";

  const pickSafeChatSlot = (rawSlot: string): string => {
    const clean = normalizeModelId(rawSlot);
    if (clean && !unavailSet.has(clean)) return clean;
    return fallbackLiveChat || clean;
  };

  const resolvedDefault = pickSafeChatSlot(gRow.default_model);

  return {
    primaryProvider,
    training,
    gemini: {
      apiKey: geminiKey,
      status: geminiKey ? gRow.status : "not_configured",
      defaultModel: resolvedDefault,
      fastModel: pickSafeChatSlot(gRow.fast_model || resolvedDefault),
      analysisModel: pickSafeChatSlot(gRow.analysis_model || resolvedDefault),
      multimodalModel: pickSafeChatSlot(gRow.multimodal_model || resolvedDefault),
      embeddingModel: normalizeModelId(gRow.embedding_model),
      discoveredModels: gRow.discovered_models || [],
      unavailableModels: gRow.unavailable_models || [],
      verifiedModels: verifiedMap,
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
      defaultModel: normalizeModelId(opRow.default_model),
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
  const list = (fb?.value as AiDiagnosticLogRecord[]) || [];
  return session.user.role_id === "staff" || session.user.role_id === "creative_staff"
    ? list.filter((l) => l.user_id === session.user.id)
    : list;
}
