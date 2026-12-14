import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  chunkKnowledgeText,
  computeLocalEmbedding,
  cosineSimilarity,
} from "@/lib/ai/doc-parser";
import {
  classifyGeminiApiError,
  createGeminiClient,
  markGeminiModelUnavailable,
  resolveAiExecutionContext,
} from "@/lib/ai/provider-manager";
import { wrapUntrustedReference } from "@/lib/ai/security";
import { getAiTrainingProfile } from "@/lib/ai/training";
import type {
  KnowledgeChunkRecord,
  KnowledgeCollection,
  KnowledgeDocumentRecord,
} from "@/lib/ai/types";
import type { SessionContext, UserRole } from "@/lib/types";

export const KNOWLEDGE_COLLECTIONS: Array<{
  id: KnowledgeCollection;
  label: string;
}> = [
  { id: "company_profile", label: "Company Profile" },
  { id: "brand_identity", label: "Brand Identity" },
  { id: "product_knowledge", label: "Product Knowledge" },
  { id: "branch_information", label: "Branch Information" },
  { id: "team_structure", label: "Team Structure" },
  { id: "employee_responsibilities", label: "Employee Responsibilities" },
  { id: "order_processing_sops", label: "Order Processing SOPs" },
  { id: "shopify_operations", label: "Shopify Operations" },
  { id: "marketing_guidelines", label: "Marketing Guidelines" },
  { id: "customer_support_guidelines", label: "Customer Support Guidelines" },
  { id: "shipping_policies", label: "Shipping Policies" },
  { id: "return_refund_policies", label: "Return & Refund Policies" },
  { id: "pricing_rules", label: "Pricing Rules" },
  { id: "technical_documentation", label: "Technical Documentation" },
  { id: "automation_rules", label: "Automation Rules" },
  { id: "faqs", label: "Frequently Asked Questions" },
  { id: "management_instructions", label: "Management Instructions" },
  { id: "custom_knowledge", label: "Custom Knowledge" },
];

const ALL_ROLES: UserRole[] = [
  "managing_director",
  "team_lead",
  "ecommerce_manager",
  "staff",
  "creative_staff",
];

async function getDevAiOs() {
  const dev = await import("@/lib/dev-fixtures");
  const state = dev.readDevState();
  if (!state.aiOs) {
    state.aiOs = {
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
    dev.writeDevState(state);
  }
  return { dev, state, ai: state.aiOs };
}

function mapTrainingCategoryToCollection(cat: string): KnowledgeCollection {
  if (cat === "brand") return "brand_identity";
  if (cat === "operations") return "order_processing_sops";
  if (cat === "marketing") return "marketing_guidelines";
  if (cat === "team") return "team_structure";
  if (cat === "reporting") return "management_instructions";
  return "custom_knowledge";
}

function computeContentHash(title: string, collection: string, content: string): string {
  return crypto
    .createHash("sha256")
    .update(`${title.trim().toLowerCase()}|${collection}|${content.trim()}`)
    .digest("hex");
}

async function generateChunkEmbeddings(
  session: SessionContext,
  texts: string[]
): Promise<{
  vectors: number[][];
  embeddingStatus: "gemini_vector" | "local_hybrid" | "keyword_only";
  embeddingModel: string | null;
}> {
  if (texts.length === 0) {
    return { vectors: [], embeddingStatus: "keyword_only", embeddingModel: null };
  }

  try {
    const ctx = await resolveAiExecutionContext(session);
    if (
      ctx.gemini.apiKey &&
      ctx.gemini.embeddingModel &&
      !ctx.gemini.unavailableModels.includes(ctx.gemini.embeddingModel)
    ) {
      const ai = createGeminiClient(ctx.gemini.apiKey);
      const res = await ai.models.embedContent({
        model: ctx.gemini.embeddingModel,
        contents: texts.slice(0, 40),
        config: { outputDimensionality: 384 },
      });
      const embs = res.embeddings || [];
      if (embs.length === texts.slice(0, 40).length && embs.every((e) => Array.isArray(e.values))) {
        const vectors = texts.map((t, idx) =>
          embs[idx]?.values && embs[idx]!.values!.length > 0
            ? embs[idx]!.values!
            : computeLocalEmbedding(t)
        );
        return {
          vectors,
          embeddingStatus: "gemini_vector",
          embeddingModel: ctx.gemini.embeddingModel,
        };
      }
    }
  } catch (err) {
    const cls = classifyGeminiApiError(err);
    if (cls.status === "model_unavailable") {
      const ctx = await resolveAiExecutionContext(session).catch(() => null);
      if (ctx?.gemini.embeddingModel) {
        await markGeminiModelUnavailable(
          session,
          ctx.gemini.embeddingModel,
          cls.message
        ).catch(() => {});
      }
    }
    // Clean fallback to deterministic 384-dim hybrid local embeddings
  }

  return {
    vectors: texts.map((t) => computeLocalEmbedding(t)),
    embeddingStatus: "local_hybrid",
    embeddingModel: "local-hybrid-384",
  };
}

export async function listKnowledgeDocuments(
  session: SessionContext
): Promise<KnowledgeDocumentRecord[]> {
  let docs: KnowledgeDocumentRecord[] = [];
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    docs = (ai.knowledgeDocs as unknown as KnowledgeDocumentRecord[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("ai_knowledge_documents")
        .select("*")
        .order("updated_at", { ascending: false });
      if (!error && data) {
        docs = data as KnowledgeDocumentRecord[];
      } else {
        const { data: fb } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "kc_ai_knowledge_fallback")
          .maybeSingle();
        docs = ((fb?.value as { docs?: KnowledgeDocumentRecord[] })?.docs) || [];
      }
    }
  }

  return docs
    .map((d) => ({
      ...d,
      indexing_status: d.is_active ? d.indexing_status || "indexed" : "disabled",
      embedding_status: d.embedding_status || "local_hybrid",
    }))
    .filter(
      (d) =>
        session.user.role_id === "team_lead" ||
        session.user.role_id === "managing_director" ||
        d.allowed_roles.includes(session.user.role_id)
    );
}

export async function upsertKnowledgeDocument(
  session: SessionContext,
  input: {
    id?: string;
    title: string;
    collection: KnowledgeCollection;
    source_type: "manual" | "file" | "url" | "workspace" | "builtin";
    source_ref?: string | null;
    content: string;
    is_active?: boolean;
    allowed_roles?: UserRole[];
  }
): Promise<KnowledgeDocumentRecord> {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Only Team Lead or Ecommerce Manager can modify company knowledge");
  }

  const now = new Date().toISOString();
  const contentHash = computeContentHash(input.title, input.collection, input.content);

  // Duplicate detection: if an identical doc exists (by content_hash) and no explicit id, reuse id cleanly
  const existingDocs = await listKnowledgeDocuments(session);
  const dupMatch = !input.id
    ? existingDocs.find((d) => d.content_hash === contentHash)
    : undefined;
  const targetId = input.id || dupMatch?.id;

  const chunksText = chunkKnowledgeText(input.content);
  const embedRes = await generateChunkEmbeddings(session, chunksText);
  const chunks = chunksText.map((c, idx) => ({
    id: crypto.randomUUID(),
    chunk_index: idx,
    content: c,
    token_estimate: Math.ceil(c.length / 4),
    embedding_json: embedRes.vectors[idx] || computeLocalEmbedding(c),
    created_at: now,
  }));

  const isActive = input.is_active ?? dupMatch?.is_active ?? true;

  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    const list = (ai.knowledgeDocs as unknown as KnowledgeDocumentRecord[]) || [];
    const prevIdx = targetId ? list.findIndex((d) => d.id === targetId) : -1;
    const prev = prevIdx >= 0 ? list[prevIdx] : null;

    const record: KnowledgeDocumentRecord = {
      id: prev?.id || targetId || crypto.randomUUID(),
      title: input.title,
      collection: input.collection,
      source_type: input.source_type,
      source_ref: input.source_ref ?? prev?.source_ref ?? null,
      content: input.content,
      content_hash: contentHash,
      version: prev ? prev.version + 1 : 1,
      is_active: isActive,
      indexing_status: isActive ? "indexed" : "disabled",
      embedding_model: embedRes.embeddingModel,
      embedding_status: embedRes.embeddingStatus,
      indexing_error: null,
      allowed_roles: input.allowed_roles || prev?.allowed_roles || ALL_ROLES,
      owner_id: session.user.id,
      chunk_count: chunks.length,
      last_indexed_at: now,
      created_at: prev?.created_at || now,
      updated_at: now,
    };

    if (prevIdx >= 0) list[prevIdx] = record;
    else list.unshift(record);
    ai.knowledgeDocs = list as unknown as Array<Record<string, unknown>>;

    const otherChunks = ((ai.knowledgeChunks as unknown as KnowledgeChunkRecord[]) || []).filter(
      (c) => c.document_id !== record.id
    );
    ai.knowledgeChunks = [
      ...otherChunks,
      ...chunks.map((c) => ({ ...c, document_id: record.id })),
    ] as unknown as Array<Record<string, unknown>>;

    dev.writeDevState(state);
    return record;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase Admin not configured");

  const docId = targetId || crypto.randomUUID();
  const { data: prev } = await admin
    .from("ai_knowledge_documents")
    .select("version, created_at")
    .eq("id", docId)
    .maybeSingle();

  const record: KnowledgeDocumentRecord = {
    id: docId,
    title: input.title,
    collection: input.collection,
    source_type: input.source_type,
    source_ref: input.source_ref || null,
    content: input.content,
    content_hash: contentHash,
    version: prev ? Number(prev.version || 1) + 1 : 1,
    is_active: isActive,
    indexing_status: isActive ? "indexed" : "disabled",
    embedding_model: embedRes.embeddingModel,
    embedding_status: embedRes.embeddingStatus,
    indexing_error: null,
    allowed_roles: input.allowed_roles || ALL_ROLES,
    owner_id: session.user.id,
    chunk_count: chunks.length,
    last_indexed_at: now,
    created_at: (prev?.created_at as string) || now,
    updated_at: now,
  };

  const { error } = await admin.from("ai_knowledge_documents").upsert(record);
  if (!error) {
    await admin.from("ai_knowledge_chunks").delete().eq("document_id", docId);
    if (chunks.length > 0) {
      await admin.from("ai_knowledge_chunks").insert(
        chunks.map((c) => ({ ...c, document_id: docId }))
      );
    }
    return record;
  }

  const { data: fb } = await admin
    .from("application_settings")
    .select("value")
    .eq("key", "kc_ai_knowledge_fallback")
    .maybeSingle();
  const fbObj = (fb?.value || { docs: [], chunks: [] }) as {
    docs: KnowledgeDocumentRecord[];
    chunks: KnowledgeChunkRecord[];
  };
  const nextDocs = fbObj.docs.filter((d) => d.id !== record.id);
  nextDocs.unshift(record);
  const nextChunks = fbObj.chunks
    .filter((c) => c.document_id !== record.id)
    .concat(chunks.map((c) => ({ ...c, document_id: record.id })));

  await admin.from("application_settings").upsert(
    {
      key: "kc_ai_knowledge_fallback",
      value: { docs: nextDocs, chunks: nextChunks },
      updated_by: session.user.id,
    },
    { onConflict: "key" }
  );
  return record;
}

export async function reindexKnowledgeDocument(
  session: SessionContext,
  docId: string
): Promise<KnowledgeDocumentRecord> {
  const docs = await listKnowledgeDocuments(session);
  const target = docs.find((d) => d.id === docId);
  if (!target) throw new Error("Knowledge document not found");
  return upsertKnowledgeDocument(session, {
    id: target.id,
    title: target.title,
    collection: target.collection,
    source_type: target.source_type,
    source_ref: target.source_ref,
    content: target.content,
    is_active: target.is_active,
    allowed_roles: target.allowed_roles,
  });
}

export async function toggleKnowledgeDocumentActive(
  session: SessionContext,
  docId: string,
  isActive: boolean
): Promise<KnowledgeDocumentRecord> {
  const docs = await listKnowledgeDocuments(session);
  const target = docs.find((d) => d.id === docId);
  if (!target) throw new Error("Knowledge document not found");
  return upsertKnowledgeDocument(session, {
    id: target.id,
    title: target.title,
    collection: target.collection,
    source_type: target.source_type,
    source_ref: target.source_ref,
    content: target.content,
    is_active: isActive,
    allowed_roles: target.allowed_roles,
  });
}

export async function syncTrainingRulesToKnowledgeStore(
  session: SessionContext
): Promise<{ syncedCount: number; documents: KnowledgeDocumentRecord[] }> {
  const [training, existing] = await Promise.all([
    getAiTrainingProfile(session),
    listKnowledgeDocuments(session),
  ]);
  let syncedCount = 0;
  for (const mod of training.modules) {
    const col = mapTrainingCategoryToCollection(mod.category);
    const already = existing.find((d) => d.source_type === "builtin" && d.source_ref === mod.id);
    const desiredHash = computeContentHash(mod.title, col, mod.content);
    if (!already || already.content_hash !== desiredHash || already.is_active !== mod.enabled) {
      await upsertKnowledgeDocument(session, {
        id: already?.id,
        title: mod.title,
        collection: col,
        source_type: "builtin",
        source_ref: mod.id,
        content: mod.content,
        is_active: mod.enabled,
      });
      syncedCount += 1;
    }
  }
  const documents = await listKnowledgeDocuments(session);
  return { syncedCount, documents };
}

export async function deleteKnowledgeDocument(session: SessionContext, docId: string) {
  if (!["team_lead", "ecommerce_manager"].includes(session.user.role_id)) {
    throw new Error("Insufficient permission to delete knowledge document");
  }
  if (session.isDevFixture) {
    const { dev, state, ai } = await getDevAiOs();
    ai.knowledgeDocs = (ai.knowledgeDocs || []).filter((d) => d.id !== docId);
    ai.knowledgeChunks = (ai.knowledgeChunks || []).filter((c) => c.document_id !== docId);
    dev.writeDevState(state);
    return;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { error } = await admin.from("ai_knowledge_documents").delete().eq("id", docId);
  if (error) {
    const { data: fb } = await admin
      .from("application_settings")
      .select("value")
      .eq("key", "kc_ai_knowledge_fallback")
      .maybeSingle();
    const fbObj = (fb?.value || { docs: [], chunks: [] }) as {
      docs: KnowledgeDocumentRecord[];
      chunks: KnowledgeChunkRecord[];
    };
    await admin.from("application_settings").upsert(
      {
        key: "kc_ai_knowledge_fallback",
        value: {
          docs: fbObj.docs.filter((d) => d.id !== docId),
          chunks: fbObj.chunks.filter((c) => c.document_id !== docId),
        },
        updated_by: session.user.id,
      },
      { onConflict: "key" }
    );
  }
}

export async function retrieveKnowledgeContext(
  session: SessionContext,
  query: string,
  topK = 5
): Promise<{
  retrievalMode: "gemini_vector+keyword" | "hybrid_local+keyword";
  durationMs: number;
  hits: Array<{
    title: string;
    collection: string;
    snippet: string;
    wrappedReference: string;
    score: number;
    embeddingStatus: string;
  }>;
}> {
  const start = Date.now();
  const [docs, training] = await Promise.all([
    listKnowledgeDocuments(session),
    getAiTrainingProfile(session),
  ]);

  let chunks: KnowledgeChunkRecord[] = [];
  if (session.isDevFixture) {
    const { ai } = await getDevAiOs();
    chunks = (ai.knowledgeChunks as unknown as KnowledgeChunkRecord[]) || [];
  } else {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.from("ai_knowledge_chunks").select("*").limit(800);
      if (!error && data) {
        chunks = data as KnowledgeChunkRecord[];
      } else {
        const { data: fb } = await admin
          .from("application_settings")
          .select("value")
          .eq("key", "kc_ai_knowledge_fallback")
          .maybeSingle();
        chunks = ((fb?.value as { chunks?: KnowledgeChunkRecord[] })?.chunks) || [];
      }
    }
  }

  const hasGeminiIndexedDocs = docs.some(
    (d) => d.is_active && d.embedding_status === "gemini_vector"
  );
  let queryGeminiVec: number[] | null = null;
  if (hasGeminiIndexedDocs) {
    const qEmbed = await generateChunkEmbeddings(session, [query]);
    if (qEmbed.embeddingStatus === "gemini_vector" && qEmbed.vectors[0]?.length) {
      queryGeminiVec = qEmbed.vectors[0];
    }
  }

  const activeDocMap = new Map(docs.filter((d) => d.is_active).map((d) => [d.id, d]));
  const queryLocalVec = computeLocalEmbedding(query);
  const queryTokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored: Array<{
    title: string;
    collection: string;
    snippet: string;
    score: number;
    embeddingStatus: string;
  }> = [];

  for (const chunk of chunks) {
    const doc = activeDocMap.get(chunk.document_id);
    if (!doc) continue;
    const activeQueryVec =
      doc.embedding_status === "gemini_vector" && queryGeminiVec
        ? queryGeminiVec
        : doc.embedding_status === "gemini_vector"
          ? null
          : queryLocalVec;
    const semantic = activeQueryVec
      ? cosineSimilarity(activeQueryVec, chunk.embedding_json || [])
      : 0;
    const lowerChunk = `${doc.title} ${chunk.content}`.toLowerCase();
    const keywordMatches = queryTokens.reduce(
      (acc, tok) => (lowerChunk.includes(tok) ? acc + 1 : acc),
      0
    );
    const keywordScore = queryTokens.length > 0 ? keywordMatches / queryTokens.length : 0;
    const combined = activeQueryVec ? semantic * 0.55 + keywordScore * 0.45 : keywordScore;
    if (combined > 0.1 || queryTokens.length === 0) {
      scored.push({
        title: doc.title,
        collection: doc.collection,
        snippet: chunk.content,
        score: Number(combined.toFixed(3)),
        embeddingStatus: doc.embedding_status || "local_hybrid",
      });
    }
  }

  // Also include enabled training modules not yet duplicated as builtin docs
  const migratedBuiltinRefs = new Set(
    docs.filter((d) => d.source_type === "builtin" && d.source_ref).map((d) => d.source_ref!)
  );
  for (const mod of training.modules.filter((m) => m.enabled && !migratedBuiltinRefs.has(m.id))) {
    const lowerMod = `${mod.title} ${mod.content}`.toLowerCase();
    const keywordMatches = queryTokens.reduce(
      (acc, tok) => (lowerMod.includes(tok) ? acc + 1 : acc),
      0
    );
    const semantic = cosineSimilarity(queryLocalVec, computeLocalEmbedding(mod.content));
    const keywordScore = queryTokens.length > 0 ? keywordMatches / queryTokens.length : 0.2;
    const combined = semantic * 0.55 + keywordScore * 0.45;
    if (combined > 0.1 || queryTokens.length <= 2) {
      scored.push({
        title: mod.title,
        collection: mapTrainingCategoryToCollection(mod.category),
        snippet: mod.content,
        score: Number(combined.toFixed(3)),
        embeddingStatus: "local_hybrid",
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    retrievalMode: queryGeminiVec ? "gemini_vector+keyword" : "hybrid_local+keyword",
    durationMs: Date.now() - start,
    hits: scored.slice(0, topK).map((h) => ({
      ...h,
      wrappedReference: wrapUntrustedReference(h.title, h.snippet),
    })),
  };
}
