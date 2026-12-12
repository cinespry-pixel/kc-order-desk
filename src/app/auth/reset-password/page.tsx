"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/primitives";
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
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-rule bg-surface px-6 py-3.5">
        <BrandMark />
      </header>
      <main className="mx-auto my-auto w-full max-w-md px-4 py-8">
        <div className="rounded-[20px] border border-rule bg-surface p-6 shadow-modal animate-kc-pop-in">
          <p className="text-[12px] font-medium text-accent">Account Security</p>
          <h1 className="mt-1 text-[19px] font-semibold tracking-[-0.015em]">Set New Password</h1>

          {error && (
            <div className="mt-3 rounded-[10px] border border-crimson/25 bg-crimson-soft px-3.5 py-2.5 text-[12px] text-crimson">
              {error}
            </div>
          )}
          {status && (
            <div className="mt-3 flex items-center gap-2 rounded-[10px] border border-emerald/25 bg-emerald-soft px-3.5 py-2.5 text-[12px] text-emerald">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{status}</span>
            </div>
          )}

          <form onSubmit={handleUpdate} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-ink">New Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-ink">Confirm Password</label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Return to login
              </Link>
              <Button type="submit" variant="primary">
                Update Password
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
