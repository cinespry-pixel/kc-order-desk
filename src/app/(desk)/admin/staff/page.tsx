"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";
import { useToast } from "@/components/toast-provider";

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  title: string;
  is_active: boolean;
  has_password: boolean;
  last_active_at: string | null;
}

export default function StaffAccountsPage() {
  const { pushToast } = useToast();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [password, setPassword] = useState("");

  async function load() {
    const res = await fetch("/api/ops/staff", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setStaff(d.staff || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/ops/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, role, password }),
    });
    const d = await res.json();
    if (!res.ok) {
      pushToast("Could not create account", { description: d.error, variant: "error" });
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    pushToast("Staff account created", { variant: "success" });
    load();
  }

  async function toggleActive(row: StaffRow) {
    const res = await fetch("/api/ops/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, is_active: !row.is_active }),
    });
    if (res.ok) load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-ink">Staff Accounts</h2>
        <p className="text-xs text-subtle">
          Individual accounts for Iswarya, Nithiya, Sasi, Kumutha &amp; Team Lead. No order assignment — every action is tracked automatically.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-rule bg-panel/60 text-subtle">
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Password</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-semibold text-ink">{s.name}</td>
                <td className="px-4 py-3 text-muted">{s.email}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-panel px-2 py-0.5 font-medium text-ink">
                    {s.role === "admin" && <ShieldCheck className="h-3 w-3 text-[#F80088]" />}
                    {s.role === "admin" ? "Team Lead / Admin" : "Staff"}
                  </span>
                </td>
                <td className="px-4 py-3 text-subtle">
                  {s.has_password ? "Set (scrypt)" : "Not set"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      s.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {s.is_active ? "Active" : "Disabled"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleActive(s)}
                    className="rounded-lg border border-rule px-2.5 py-1 text-xs hover:bg-panel"
                  >
                    {s.is_active ? "Disable" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        onSubmit={createAccount}
        className="rounded-xl border border-rule bg-surface p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <UserPlus className="h-4 w-4 text-[#F80088]" /> Add Staff Account
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "staff")}
            className="rounded-lg border border-rule bg-surface px-3 py-2 text-xs text-ink"
          >
            <option value="staff">Staff</option>
            <option value="admin">Team Lead / Admin</option>
          </select>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Initial password (min 6)"
            className="rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#F80088] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d80076]"
        >
          Create Account
        </button>
      </form>
    </div>
  );
}
