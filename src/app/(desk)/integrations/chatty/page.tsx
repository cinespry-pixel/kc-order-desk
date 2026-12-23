import { redirect } from "next/navigation";
import { ExternalLink, MessageSquare, Database, Sparkles } from "lucide-react";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ChattyIntegrationPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const chattyUrl = process.env.NEXT_PUBLIC_CHATTY_URL || "http://localhost:3002";
  const hasVercelBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">WhatsApp &amp; AI Automation (Chatty)</h2>
          <p className="text-xs text-subtle">
            Connected to your Gemini-powered Chatty workspace with Vercel &amp; Supabase storage
          </p>
        </div>
        <a
          href={chattyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d80076]"
        >
          Open Chatty Workspace <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <MessageSquare className="h-4 w-4 text-emerald-600" />
            Chatty Endpoint
          </div>
          <div className="font-mono text-xs text-muted break-all">{chattyUrl}</div>
          <p className="text-[11px] text-subtle">
            Set <code>NEXT_PUBLIC_CHATTY_URL</code> in Vercel to point to your live Chatty deployment.
          </p>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Sparkles className="h-4 w-4 text-[#F80088]" />
            LLM Provider
          </div>
          <div className="text-xs font-semibold text-ink">Google Gemini (gemini-2.5-flash)</div>
          <p className="text-[11px] text-subtle">
            Bilingual Tamil &amp; English support configured for K. Chinnadurai &amp; Co.
          </p>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Database className="h-4 w-4 text-blue-600" />
            Vercel Blob Storage
          </div>
          <div className="text-xs font-semibold">
            {hasVercelBlob ? (
              <span className="text-emerald-700">Connected (BLOB_READ_WRITE_TOKEN set)</span>
            ) : (
              <span className="text-amber-700">Pending (add BLOB_READ_WRITE_TOKEN in Vercel)</span>
            )}
          </div>
          <p className="text-[11px] text-subtle">
            Stores shipping label PDFs, manifests, and WhatsApp media alongside Supabase.
          </p>
        </div>
      </div>
    </div>
  );
}
