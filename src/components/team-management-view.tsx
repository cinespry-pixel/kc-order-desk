"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { KeyRound, UserPlus, X } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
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
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />

      <PageHeader
        eyebrow="Access Governance & Targets"
        title={`Team Management (${profiles.length})`}
        actions={
          isLead && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <UserPlus className="h-4 w-4" />
              <span>Provision Account</span>
            </Button>
          )
        }
      />

      <SurfaceCard padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Phone (E.164)</th>
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5">Staff Availability</th>
                <th className="px-4 py-2.5">Daily Target</th>
                {isLead && <th className="px-4 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => {
                const sm = staff.find((s) => s.id === p.id);
                return (
                  <tr key={p.id} className="transition-colors hover:bg-panel/45">
                    <td className="ledger-cell">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={p.full_name}
                          initials={p.avatar_initials}
                          size="sm"
                          online={p.is_active}
                        />
                        <div>
                          <div className="font-medium text-ink">{p.full_name}</div>
                          <div className="text-[11.5px] text-muted">{p.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="ledger-cell text-[12.5px]">
                      {p.job_title || ROLE_LABELS[p.role_id]}
                      {sm ? ` · ${sm.staff_code}` : ""}
                    </td>
                    <td className="ledger-cell text-[12.5px] tabular-nums text-muted">
                      {p.phone_e164 || "—"}
                    </td>
                    <td className="ledger-cell">
                      <span
                        className={`inline-flex rounded-[8px] px-2 py-0.5 text-[11px] font-medium ${
                          p.is_active
                            ? "bg-emerald-soft text-emerald"
                            : "bg-crimson-soft text-crimson"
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
                          className={`rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            sm.is_available
                              ? "bg-emerald-soft text-emerald"
                              : "bg-amber-soft text-amber"
                          } disabled:cursor-default`}
                        >
                          {sm.is_available ? "Available" : "Paused"}
                        </button>
                      ) : (
                        <span className="text-[12px] text-subtle">N/A</span>
                      )}
                    </td>
                    <td className="ledger-cell">
                      {sm ? (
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
                          className="h-8 w-20 rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12.5px] tabular-nums disabled:opacity-60"
                        />
                      ) : (
                        <span className="text-[12px] text-subtle">—</span>
                      )}
                    </td>
                    {isLead && (
                      <td className="ledger-cell space-x-1.5 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            updateMember(
                              p.id,
                              { action: "reset_password" },
                              `Password reset sent for ${p.email}`
                            )
                          }
                        >
                          <KeyRound className="h-3 w-3" />
                          Reset
                        </Button>
                        <Button
                          size="sm"
                          variant={p.is_active ? "danger" : "secondary"}
                          onClick={() =>
                            updateMember(
                              p.id,
                              { is_active: !p.is_active },
                              `${p.full_name} ${p.is_active ? "deactivated" : "activated"}`
                            )
                          }
                        >
                          {p.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Provision Account Modal */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-6 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <Dialog.Title className="text-[16px] font-semibold">
                Provision Internal Account
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <form onSubmit={handleProvision} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Company Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  WhatsApp Phone (E.164)
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919840010099"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Role</label>
                  <select
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value as UserRole)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[13px]"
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
                    <label className="mb-1 block text-[12px] font-medium text-ink">
                      Daily Target
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={dailyTarget}
                      onChange={(e) => setDailyTarget(Number(e.target.value))}
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] tabular-nums"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button variant="secondary">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Provisioning…" : "Create Account"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </PageTransition>
  );
}
