import zlib from "zlib";
import { isAllowedPublicHttpsUrl } from "@/lib/ai/security";

export interface ExtractedDocResult {
  text: string;
  warning?: string;
}

/**
 * Extracts text from TXT, MD, CSV, DOCX (word/document.xml), and standard PDF text streams
 * using pure Node.js built-ins (no native binaries that break serverless Edge/Vercel builds).
 */
export function extractTextFromUploadedBuffer(
  filename: string,
  buffer: Buffer
): ExtractedDocResult {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv") || lower.endsWith(".json")) {
    return { text: buffer.toString("utf8").replace(/\r\n/g, "\n").trim() };
  }

  if (lower.endsWith(".docx")) {
    try {
      const xmlText = extractDocxXmlFromZipBuffer(buffer);
      if (!xmlText) {
        return {
          text: "",
          warning: "Could not locate word/document.xml inside DOCX archive; paste text manually if encrypted.",
        };
      }
      const plain = xmlText
        .replace(/<\/w:p>/g, "\n")
        .replace(/<w:tab\/>/g, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      return { text: plain };
    } catch {
      return {
        text: "",
        warning: "Unable to decompress DOCX file. Upload .txt/.md/.csv or paste contents directly.",
      };
    }
  }

  if (lower.endsWith(".pdf")) {
    try {
      const extracted = extractTextFromPdfBuffer(buffer);
      if (!extracted) {
        return {
          text: "",
          warning:
            "This PDF appears scanned/image-only or compressed with unsupported streams. Copy & paste the text manually into Knowledge Studio.",
        };
      }
      return { text: extracted };
    } catch {
      return {
        text: "",
        warning: "PDF parsing encountered an encrypted stream; paste text directly instead.",
      };
    }
  }

  // Fallback UTF-8 attempt
  const fallback = buffer.toString("utf8").replace(/[^\x09\x0A\x0D\x20-\x7E\u0B80-\u0BFF\u0900-\u097F]/g, " ");
  return {
    text: fallback.replace(/\s{2,}/g, " ").trim(),
    warning: fallback.trim() ? undefined : "Unsupported binary file format.",
  };
}

function extractDocxXmlFromZipBuffer(buf: Buffer): string | null {
  // Scan local file headers (PK\x03\x04 = 0x04034b50) for word/document.xml
  let offset = 0;
  while (offset + 30 < buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) {
      offset++;
      continue;
    }
    const compressionMethod = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const fileNameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    if (dataStart + compressedSize > buf.length) break;

    const entryName = buf.subarray(nameStart, nameStart + fileNameLen).toString("utf8");
    const dataSlice = buf.subarray(dataStart, dataStart + compressedSize);
    if (entryName === "word/document.xml") {
      if (compressionMethod === 0) return dataSlice.toString("utf8");
      if (compressionMethod === 8) return zlib.inflateRawSync(dataSlice).toString("utf8");
    }
    offset = dataStart + compressedSize;
  }
  return null;
}

function extractTextFromPdfBuffer(buf: Buffer): string {
  const rawLatin = buf.toString("latin1");
  const pieces: string[] = [];

  // Pull text inside PDF text parentheses from both uncompressed and FlateDecode streams
  const extractParenthesesText = (chunk: string) => {
    const matches = chunk.matchAll(/\(([^()\\]{2,}|\\.)\)\s*(Tj|TJ|')/g);
    for (const m of matches) {
      const cleaned = m[1]
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, " ")
        .replace(/\\([()\\])/g, "$1")
        .trim();
      if (cleaned && /[A-Za-z0-9\u0B80-\u0BFF]/.test(cleaned)) {
        pieces.push(cleaned);
      }
    }
  };

  extractParenthesesText(rawLatin);

  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = streamRegex.exec(rawLatin)) !== null && guard < 120) {
    guard++;
    try {
      const streamBytes = Buffer.from(m[1], "latin1");
      const inflated = zlib.inflateSync(streamBytes).toString("latin1");
      extractParenthesesText(inflated);
    } catch {
      // Non-zlib or image stream — skip safely
    }
  }

  return pieces.join(" ").replace(/\s{2,}/g, " ").trim();
}

export async function fetchAuthorizedUrlText(rawUrl: string): Promise<ExtractedDocResult> {
  const check = isAllowedPublicHttpsUrl(rawUrl);
  if (!check.ok) {
    return { text: "", warning: check.reason || "Blocked URL" };
  }
  const res = await fetch(rawUrl, {
    headers: { "User-Agent": "KCWorkspace-KnowledgeIndexer/1.0" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    return { text: "", warning: `URL returned HTTP ${res.status}` };
  }
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text") && !contentType.includes("json")) {
    return { text: "", warning: `Unsupported remote content-type: ${contentType}` };
  }
  const html = await res.text();
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return { text: stripped.slice(0, 30_000) };
}

export function chunkKnowledgeText(text: string, maxChars = 750, overlap = 100): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  let idx = 0;
  while (idx < clean.length) {
    const end = Math.min(clean.length, idx + maxChars);
    let cut = end;
    if (end < clean.length) {
      const lastBreak = Math.max(clean.lastIndexOf("\n", end), clean.lastIndexOf(". ", end));
      if (lastBreak > idx + 200) cut = lastBreak + 1;
    }
    const piece = clean.slice(idx, cut).trim();
    if (piece) chunks.push(piece);
    if (cut >= clean.length) break;
    idx = Math.max(cut - overlap, idx + 100);
  }
  return chunks;
}

/** Deterministic local trigram/token 64-dim vector embedding for hybrid RAG without external embedding APIs */
export function computeLocalEmbedding(text: string): number[] {
  const vec = new Array<number>(64).fill(0);
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  const words = normalized.split(/\s+/).filter((w) => w.length >= 2);
  for (const word of words) {
    let h = 2166136261;
    for (let i = 0; i < word.length; i++) {
      h ^= word.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    vec[Math.abs(h) % 64] += 1;
    for (let j = 0; j + 3 <= word.length; j++) {
      const tri = word.slice(j, j + 3);
      let th = 2166136261;
      for (let k = 0; k < tri.length; k++) {
        th ^= tri.charCodeAt(k);
        th = Math.imul(th, 16777619);
      }
      vec[Math.abs(th) % 64] += 0.5;
    }
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Math.round((v / norm) * 10000) / 10000);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}
