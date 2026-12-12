"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { KeyRound, UserPlus, X } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { ROLE_LABELS } from "@/lib/rbac";
import type { Profile, StaffMember, UserRole } from "@/lib/types";

export function TeamManagementView({
  initialProfiles,
  initialStaff,
  userRole,
  isDevFixture = false,
}: {
  initialProfiles: Profile[];
  initialStaff: StaffMember[];
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const { pushToast } = useToast();
  const [profiles, setProfiles] = useState(initialProfiles);
  const [staff, setStaff] = useState(initialStaff);
  const [createOpen, setCreateOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState<UserRole>("staff");
  const [dailyTarget, setDailyTarget] = useState(25);
  const [saving, setSaving] = useState(false);

  const isLead = userRole === "team_lead";

  async function reloadTeam() {
    const res = await fetch("/api/team");
    if (res.ok) {
      const data = (await res.json()) as {
        profiles: Profile[];
        staffMembers: StaffMember[];
      };
      setProfiles(data.profiles);
      setStaff(data.staffMembers);
    }
  }

  async function handleProvision(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone_e164: phone || null,
          role_id: roleId,
          daily_target: dailyTarget,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Provisioning failed");
      pushToast("Account provisioned", {
        description: `${fullName} (${ROLE_LABELS[roleId]})`,
        variant: "success",
      });
      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      await reloadTeam();
    } catch (err) {
      pushToast("Provisioning failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function updateMember(id: string, payload: Record<string, unknown>, label: string) {
    try {
      const res = await fetch(`/api/team/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      pushToast(data.message || label, { variant: "success" });
      await reloadTeam();
    } catch (err) {
      pushToast("Action failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    }
  }

  return (
    <div className="space-y-5">
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">Access Governance &amp; Targets</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            Team Management ({profiles.length})
          </h1>
        </div>

        {isLead && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Provision Account</span>
          </button>
        )}
      </div>

      {/* Directory Table */}
      <div className="overflow-x-auto border border-rule bg-surface">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
              <th className="px-3 py-2">Member</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Phone (E.164)</th>
              <th className="px-3 py-2">Account</th>
              <th className="px-3 py-2">Staff Availability</th>
              <th className="px-3 py-2">Daily Target</th>
              {isLead && <th className="px-3 py-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {profiles.map((p) => {
              const sm = staff.find((s) => s.id === p.id);
              return (
                <tr key={p.id} className="hover:bg-panel/50">
                  <td className="ledger-cell">
                    <div className="font-medium text-ink">{p.full_name}</div>
                    <div className="font-mono text-[11px] text-muted">{p.email}</div>
                  </td>
                  <td className="ledger-cell font-mono text-[11px]">
                    {p.job_title || ROLE_LABELS[p.role_id]}
                    {sm ? ` · ${sm.staff_code}` : ""}
                  </td>
                  <td className="ledger-cell font-mono text-[12px] text-muted">
                    {p.phone_e164 || "—"}
                  </td>
                  <td className="ledger-cell">
                    <span
                      className={`inline-flex border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        p.is_active
                          ? "border-emerald/40 bg-emerald-soft text-emerald"
                          : "border-crimson/40 bg-crimson-soft text-crimson"
                      }`}
                    >
                      {p.is_active ? "Active" : "Deactivated"}
                    </span>
                  </td>
                  <td className="ledger-cell">
                    {sm ? (
                      <button
                        type="button"
                        disabled={!isLead}
                        onClick={() =>
                          updateMember(
                            p.id,
                            { is_available: !sm.is_available },
                            `Availability updated for ${p.full_name}`
                          )
                        }
                        className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                          sm.is_available
                            ? "border-emerald/40 bg-emerald-soft text-emerald"
                            : "border-amber/40 bg-amber-soft text-amber"
                        } disabled:cursor-default`}
                      >
                        {sm.is_available ? "Available" : "Paused"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-subtle">N/A</span>
                    )}
                  </td>
                  <td className="ledger-cell">
                    {sm ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={500}
                          disabled={!isLead}
                          defaultValue={sm.daily_target}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val >= 1 && val !== sm.daily_target) {
                              updateMember(p.id, { daily_target: val }, "Daily target updated");
                            }
                          }}
                          aria-label={`Daily target for ${p.full_name}`}
                          className="h-7 w-16 border border-rule-strong bg-canvas px-2 font-mono text-[12px] tabular-nums disabled:opacity-60"
                        />
                      </div>
                    ) : (
                      <span className="text-[11px] text-subtle">—</span>
                    )}
                  </td>
                  {isLead && (
                    <td className="ledger-cell text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          updateMember(
                            p.id,
                            { action: "reset_password" },
                            `Password reset sent for ${p.email}`
                          )
                        }
                        className="inline-flex h-7 items-center gap-1 border border-rule-strong bg-canvas px-2 text-[11px] hover:bg-panel"
                      >
                        <KeyRound className="h-3 w-3" />
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateMember(
                            p.id,
                            { is_active: !p.is_active },
                            `${p.full_name} ${p.is_active ? "deactivated" : "activated"}`
                          )
                        }
                        className={`inline-flex h-7 items-center border px-2 text-[11px] ${
                          p.is_active
                            ? "border-crimson/40 text-crimson hover:bg-crimson-soft"
                            : "border-emerald/40 text-emerald hover:bg-emerald-soft"
                        }`}
                      >
                        {p.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Provision Account Modal */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-md -translate-x-1/2 -translate-y-1/2 border border-rule-strong bg-surface p-5 text-ink">
            <div className="flex items-center justify-between border-b border-rule pb-2.5">
              <Dialog.Title className="text-[15px] font-semibold">
                Provision Internal Account
              </Dialog.Title>
              <Dialog.Close className="text-muted hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <form onSubmit={handleProvision} className="mt-4 space-y-3">
              <div>
                <label className="editorial-label block mb-1">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px]"
                />
              </div>
              <div>
                <label className="editorial-label block mb-1">Company Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px]"
                />
              </div>
              <div>
                <label className="editorial-label block mb-1">WhatsApp Phone (E.164)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919840010099"
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="editorial-label block mb-1">Role</label>
                  <select
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value as UserRole)}
                    className="h-9 w-full border border-rule-strong bg-canvas px-2 text-[13px]"
                  >
                    <option value="staff">Order Processing</option>
                    <option value="creative_staff">Creative Team (Video/Camera)</option>
                    <option value="ecommerce_manager">Ecommerce Manager</option>
                    <option value="team_lead">Team Lead</option>
                    <option value="managing_director">Managing Director</option>
                  </select>
                </div>
                {roleId === "staff" && (
                  <div>
                    <label className="editorial-label block mb-1">Daily Target</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={dailyTarget}
                      onChange={(e) => setDailyTarget(Number(e.target.value))}
                      className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[13px]"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close className="h-8 border border-rule-strong px-3 text-[12px]">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 bg-accent px-4 text-[12px] font-medium text-accent-ink disabled:opacity-50"
                >
                  {saving ? "Provisioning…" : "Create Account"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
