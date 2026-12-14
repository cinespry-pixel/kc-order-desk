import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import {
  extractTextFromUploadedBuffer,
  fetchAuthorizedUrlText,
} from "@/lib/ai/doc-parser";
import {
  KNOWLEDGE_COLLECTIONS,
  deleteKnowledgeDocument,
  listKnowledgeDocuments,
  reindexKnowledgeDocument,
  retrieveKnowledgeContext,
  syncTrainingRulesToKnowledgeStore,
  toggleKnowledgeDocumentActive,
  upsertKnowledgeDocument,
} from "@/lib/ai/knowledge-store";
import type { KnowledgeCollection } from "@/lib/ai/types";

const knowledgeSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(160),
  collection: z.string().default("custom_knowledge"),
  source_type: z.enum(["manual", "file", "url", "workspace", "builtin"]).default("manual"),
  source_ref: z.string().max(400).nullable().optional(),
  content: z.string().trim().optional(),
  url: z.string().url().optional(),
  is_active: z.boolean().optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q");
  try {
    if (query) {
      const retrieval = await retrieveKnowledgeContext(auth.session, query, 5);
      return NextResponse.json(retrieval);
    }
    const documents = await listKnowledgeDocuments(auth.session);
    return NextResponse.json({ documents, collections: KNOWLEDGE_COLLECTIONS });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load knowledge base", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;

  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file") as File | null;
      const title = String(form.get("title") || file?.name || "Uploaded Knowledge Document").trim();
      const collection = String(form.get("collection") || "custom_knowledge") as KnowledgeCollection;
      if (!file) return jsonError("No file provided", 400);
      if (file.size > 4_000_000) return jsonError("File exceeds 4 MB limit", 400);

      const buf = Buffer.from(await file.arrayBuffer());
      const parsed = extractTextFromUploadedBuffer(file.name, buf);
      if (!parsed.text.trim()) {
        return jsonError(parsed.warning || "Could not extract readable text from file.", 400);
      }

      const document = await upsertKnowledgeDocument(auth.session, {
        title,
        collection,
        source_type: "file",
        source_ref: file.name,
        content: parsed.text.slice(0, 60_000),
      });
      return NextResponse.json({ document, warning: parsed.warning }, { status: 201 });
    }

    const body = await request.json().catch(() => null);
    const parsed = knowledgeSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid knowledge payload", 400);
    }

    let finalContent = parsed.data.content || "";
    if (parsed.data.source_type === "url" && parsed.data.url) {
      const fetched = await fetchAuthorizedUrlText(parsed.data.url);
      if (!fetched.text) {
        return jsonError(fetched.warning || "Could not read text from URL", 400);
      }
      finalContent = fetched.text;
    }

    if (!finalContent.trim()) {
      return jsonError("Knowledge document content is required", 400);
    }

    const document = await upsertKnowledgeDocument(auth.session, {
      id: parsed.data.id,
      title: parsed.data.title,
      collection: parsed.data.collection as KnowledgeCollection,
      source_type: parsed.data.source_type,
      source_ref: parsed.data.url || parsed.data.source_ref || null,
      content: finalContent,
      is_active: parsed.data.is_active,
    });
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save knowledge", 400);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as {
    action?: "reindex" | "toggle_active" | "sync_builtin_rules";
    id?: string;
    is_active?: boolean;
  } | null;

  try {
    if (body?.action === "sync_builtin_rules") {
      const res = await syncTrainingRulesToKnowledgeStore(auth.session);
      return NextResponse.json(res);
    }
    if (body?.action === "reindex" && body.id) {
      const document = await reindexKnowledgeDocument(auth.session, body.id);
      const documents = await listKnowledgeDocuments(auth.session);
      return NextResponse.json({ document, documents });
    }
    if (body?.action === "toggle_active" && body.id) {
      const document = await toggleKnowledgeDocumentActive(
        auth.session,
        body.id,
        Boolean(body.is_active)
      );
      const documents = await listKnowledgeDocuments(auth.session);
      return NextResponse.json({ document, documents });
    }
    return jsonError("Unsupported knowledge PATCH action", 400);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Knowledge update failed", 400);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiSession(["team_lead", "ecommerce_manager"]);
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return jsonError("Document id is required", 400);
  try {
    await deleteKnowledgeDocument(auth.session, id);
    const documents = await listKnowledgeDocuments(auth.session);
    return NextResponse.json({ ok: true, documents });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to delete document", 400);
  }
}
