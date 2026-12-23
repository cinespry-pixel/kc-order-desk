import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Database,
  ExternalLink,
  GitBranch,
  Inbox,
  MessageSquare,
  QrCode,
  Sparkles,
  Users,
} from "lucide-react";
import { getCurrentSession } from "@/lib/data-repository";
import { WhatsAppCoexistenceCard } from "@/components/whatsapp-coexistence-card";

export const dynamic = "force-dynamic";

export default async function ChattyWorkspacePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const chattyUrl = process.env.NEXT_PUBLIC_CHATTY_URL || "http://localhost:3002";
  const hasVercelBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  const modules = [
    {
      title: "Live Inbox",
      desc: "Real-time WhatsApp & visitor threads with 1-click human takeover and SLA tracking.",
      href: "/marketing/inbox",
      icon: Inbox,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      title: "Visual Flow Builder",
      desc: "Automated conversation flows, greetings, order tracking replies, and lead capture.",
      href: "/marketing/journeys",
      icon: GitBranch,
      accent: "bg-violet-50 text-violet-700",
    },
    {
      title: "WhatsApp Studio",
      desc: "Broadcasts, campaigns, bilingual English/Tamil replies & WAHA/QR automation.",
      href: "/marketing/whatsapp",
      icon: MessageSquare,
      accent: "bg-pink-50 text-[#F80088]",
    },
    {
      title: "Audience & Leads",
      desc: "Unified customer contacts captured automatically from WhatsApp & store chats.",
      href: "/marketing/audience",
      icon: Users,
      accent: "bg-blue-50 text-blue-700",
    },
    {
      title: "Automation Reports",
      desc: "Conversation volume, AI deflection rate, response times & campaign metrics.",
      href: "/marketing/reports",
      icon: BarChart3,
      accent: "bg-slate-100 text-slate-700",
    },
    {
      title: "Gemini AI Agent",
      desc: "Powered by Google Gemini (gemini-2.5-flash) trained on K. Chinnadurai & Co. store info.",
      href: "/marketing/copilot",
      icon: Bot,
      accent: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Hero matching PersonaliAI/chatty style */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-rule bg-surface p-6 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-[#F80088]">
            <Sparkles className="h-3.5 w-3.5" />
            Chatty by PersonaliAI · K. Chinnadurai &amp; Co.
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">
            WhatsApp &amp; Omnichannel AI Automation
          </h2>
          <p className="text-sm text-subtle">
            Autonomous Gemini AI agent for customer questions, order tracking, lead capture &amp; human takeover — no legacy Meta API clutter.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={chattyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#F80088] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#d80076] transition"
          >
            Open Full Chatty App <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      {/* Infrastructure Status */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-rule bg-surface p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Bot className="h-4 w-4 text-[#F80088]" />
            LLM Engine
          </div>
          <div className="text-xs font-semibold text-ink">Google Gemini (gemini-2.5-flash)</div>
          <p className="text-[11px] text-subtle">English + Tamil (`ta,en`) · Self-hosted unlimited quotas</p>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <QrCode className="h-4 w-4 text-emerald-600" />
            WhatsApp Bridge (Chatty / WAHA)
          </div>
          <div className="text-xs font-semibold text-ink break-all font-mono">{chattyUrl}</div>
          <p className="text-[11px] text-subtle">Cloned locally from PersonaliAI/chatty · Docker/Vercel ready</p>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Database className="h-4 w-4 text-blue-600" />
            Storage (Supabase + Vercel Blob)
          </div>
          <div className="text-xs font-semibold">
            {hasVercelBlob ? (
              <span className="text-emerald-700">Connected (BLOB_READ_WRITE_TOKEN)</span>
            ) : (
              <span className="text-amber-700">Ready — connect Blob in Vercel Storage tab</span>
            )}
          </div>
          <p className="text-[11px] text-subtle">Shared media, PDF shipping labels &amp; manifests</p>
        </div>
      </div>

      {/* WhatsApp Coexistence Connection */}
      <WhatsAppCoexistenceCard />

      {/* Chatty Modules Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <Link
              key={m.title}
              href={m.href}
              className="group flex flex-col justify-between rounded-xl border border-rule bg-surface p-5 transition hover:border-[#F80088]/50"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${m.accent}`}>
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-subtle group-hover:text-[#F80088] transition" />
                </div>
                <h3 className="mt-4 text-sm font-bold text-ink">{m.title}</h3>
                <p className="mt-1 text-xs text-subtle leading-relaxed">{m.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
