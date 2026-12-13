"use client";

import React, { useMemo, useState } from "react";
import { Download, Plus, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import type {
  MarketingChannel,
  MarketingContact,
  MarketingLanguage,
  MarketingSegment,
} from "@/lib/marketing/types";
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
import { EmptyMarketingState, StatusPill, formatInr } from "./marketing-ui";

export function AudienceCrmView({
  initialContacts,
  initialSegments,
  branches,
  userRole,
}: {
  initialContacts: MarketingContact[];
  initialSegments: MarketingSegment[];
  branches: string[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [contacts, setContacts] = useState<MarketingContact[]>(initialContacts);
  const [segments, setSegments] = useState<MarketingSegment[]>(initialSegments);
  const [selectedSlug, setSelectedSlug] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [branch, setBranch] = useState(branches[0] || "Main Flagship");
  const [language, setLanguage] = useState<MarketingLanguage>("en");
  const [preferredChannel, setPreferredChannel] =
    useState<MarketingChannel>("whatsapp");
  const [waOptIn, setWaOptIn] = useState(true);
  const [emailOptIn, setEmailOptIn] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManage = userRole !== "managing_director";

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (selectedSlug === "vip" && c.total_spent < 15000 && c.lifecycle_stage !== "vip")
        return false;
      if (selectedSlug === "repeat" && c.total_orders < 2) return false;
      if (selectedSlug === "new_customers" && c.total_orders > 1) return false;
      if (selectedSlug === "whatsapp_opted_in" && !c.whatsapp_opt_in) return false;
      if (selectedSlug === "email_opted_in" && !c.email_opt_in) return false;
      if (q) {
        const hay = `${c.full_name} ${c.email || ""} ${c.phone_e164 || ""} ${c.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [contacts, selectedSlug, search]);

  async function syncFromShopify() {
    if (!canManage) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/marketing/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_shopify" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      const listRes = await fetch("/api/marketing/contacts");
      const listJson = await listRes.json();
      if (listRes.ok) {
        setContacts(listJson.contacts || []);
        setSegments(listJson.segments || []);
      }
      pushToast(`Synced CRM from Shopify Orders (${json.synced} updated)`, {
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Sync failed", { variant: "error" });
    } finally {
      setSyncing(false);
    }
  }

  async function addContact(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !canManage) return;
    setSaving(true);
    try {
      const res = await fetch("/api/marketing/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone_e164: phone.trim() || null,
          email: email.trim() || null,
          branch,
          preferred_language: language,
          preferred_channel: preferredChannel,
          whatsapp_opt_in: waOptIn,
          email_opt_in: emailOptIn,
          sms_opt_in: waOptIn,
          voice_opt_in: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save contact");
      setContacts((prev) => [json.contact, ...prev]);
      setFullName("");
      setPhone("");
      setEmail("");
      setShowAdd(false);
      pushToast("CRM contact saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Customer Intelligence & Dynamic RFM"
        title="Audience & CRM"
        description="Unified verified customer profiles synced from Shopify Orders with channel consent history, RFM lifecycle scoring, and dynamic segments."
        actions={
          <div className="flex flex-wrap gap-2">
            <a href="/api/marketing/contacts?format=csv">
              <Button variant="secondary" size="md">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </a>
            {canManage && (
              <>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={syncing}
                  onClick={syncFromShopify}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  Sync Shopify Orders
                </Button>
                <Button variant="primary" size="md" onClick={() => setShowAdd(true)}>
                  <Plus className="h-4 w-4" />
                  Add Contact
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="flex items-start gap-2.5 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[12px] text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
        <p>
          <strong className="text-ink">Verified Identity Matching:</strong> Customer records are matched strictly on verified E.164 phone or email — never merged by name similarity alone.
        </p>
      </div>

      {/* Dynamic Segment Pills */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={selectedSlug === "all" ? "primary" : "subtle"}
          size="sm"
          onClick={() => setSelectedSlug("all")}
        >
          All Contacts ({contacts.length})
        </Button>
        {segments.slice(0, 8).map((s) => (
          <Button
            key={s.id}
            variant={selectedSlug === s.slug ? "primary" : "subtle"}
            size="sm"
            onClick={() => setSelectedSlug(s.slug)}
          >
            {s.name} ({s.member_count ?? 0})
          </Button>
        ))}
      </div>

      {/* Contacts Table */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Customer Directory"
          subtitle={`${filteredContacts.length} contacts matching filter`}
          action={
            <div className="relative w-64 max-w-full">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, email, tag..."
                className="h-8.5 w-full rounded-[9px] border border-rule bg-panel/60 pl-8 pr-3 text-[12.5px] text-ink outline-none focus:border-accent"
              />
            </div>
          }
        />

        {filteredContacts.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={Users}
              title="No CRM contacts found"
              description="Click Sync Shopify Orders to import verified buyers automatically or add a consented contact manually."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Verified Contact</th>
                  <th className="px-4 py-2.5">Branch / Lang</th>
                  <th className="px-4 py-2.5">Lifecycle / Score</th>
                  <th className="px-4 py-2.5">Orders / LTV</th>
                  <th className="px-4 py-2.5">Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filteredContacts.map((c) => (
                  <tr key={c.id} className="hover:bg-panel/40">
                    <td className="px-4 py-3 font-semibold text-ink">{c.full_name}</td>
                    <td className="px-4 py-3 text-muted">
                      <p>{c.phone_e164 || "—"}</p>
                      <p className="text-[11px]">{c.email || "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {c.branch} · {c.preferred_language.toUpperCase()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={c.lifecycle_stage} />
                      <span className="ml-2 text-[11px] text-muted tabular-nums">
                        Score {c.lead_score}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink">
                      {c.total_orders} orders · {formatInr(c.total_spent)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.whatsapp_opt_in && <StatusPill status="active" label="WA" />}
                        {c.email_opt_in && <StatusPill status="active" label="Email" />}
                        {c.sms_opt_in && <StatusPill status="active" label="SMS" />}
                        {!c.whatsapp_opt_in && !c.email_opt_in && !c.sms_opt_in && (
                          <StatusPill status="paused" label="None" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Add Contact Dialog */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={addContact}
            className="w-full max-w-md space-y-3 rounded-[16px] border border-rule bg-surface p-5 shadow-elevated"
          >
            <h3 className="text-[15px] font-semibold text-ink">Add Consented Contact</h3>
            <div>
              <label className="text-[12px] font-medium text-muted">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Phone (E.164)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919840010000"
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="h-9 rounded-[9px] border border-rule bg-panel/60 px-2 text-[12px] text-ink"
              >
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as MarketingLanguage)}
                className="h-9 rounded-[9px] border border-rule bg-panel/60 px-2 text-[12px] text-ink"
              >
                <option value="ta">Tamil</option>
                <option value="en">English</option>
                <option value="tanglish">Tanglish</option>
                <option value="hi">Hindi</option>
              </select>
              <select
                value={preferredChannel}
                onChange={(e) => setPreferredChannel(e.target.value as MarketingChannel)}
                className="h-9 rounded-[9px] border border-rule bg-panel/60 px-2 text-[12px] text-ink"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
              </select>
            </div>
            <div className="flex gap-4 text-[12.5px] text-ink">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={waOptIn}
                  onChange={(e) => setWaOptIn(e.target.checked)}
                />
                WhatsApp & SMS Opt-In
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={emailOptIn}
                  onChange={(e) => setEmailOptIn(e.target.checked)}
                />
                Email Opt-In
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                Save Contact
              </Button>
            </div>
          </form>
        </div>
      )}
    </PageTransition>
  );
}
