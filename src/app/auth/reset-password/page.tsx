"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setStatus("Password recovery requires live Supabase Auth configuration.");
      return;
    }
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setError(err.message);
      return;
    }
    setStatus("Password updated successfully. You may now sign in.");
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-rule bg-surface px-6 py-3">
        <BrandMark />
      </header>
      <main className="mx-auto my-auto w-full max-w-md px-4">
        <div className="border border-rule-strong bg-surface p-6">
          <div className="editorial-label">Account Security</div>
          <h1 className="mt-1 text-lg font-semibold">Set New Password</h1>
          {error && (
            <div className="mt-3 border border-crimson/40 bg-crimson-soft px-3 py-2 text-[12px] text-crimson">
              {error}
            </div>
          )}
          {status && (
            <div className="mt-3 border border-emerald/40 bg-emerald-soft px-3 py-2 text-[12px] text-emerald">
              {status}
            </div>
          )}
          <form onSubmit={handleUpdate} className="mt-4 space-y-3">
            <div>
              <label className="editorial-label block mb-1">New Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 w-full border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Confirm Password</label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="h-9 w-full border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <Link href="/login" className="text-[12px] text-muted underline">
                Return to login
              </Link>
              <button
                type="submit"
                className="h-9 bg-accent px-4 text-[13px] font-medium text-accent-ink"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
