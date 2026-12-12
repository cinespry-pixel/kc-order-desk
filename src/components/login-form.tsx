"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KcLoaderScreen } from "@/components/kc-loader";
import { useToast } from "@/components/toast-provider";

const DEV_ACCOUNTS = [
  { label: "Team Lead", email: "lead@kchinnadurai.in", name: "Deepak" },
  { label: "Ecom Manager", email: "kanish@kchinnadurai.in", name: "Kanish" },
  { label: "MD (Read-Only)", email: "md@kchinnadurai.in", name: "Siva Keerthivasan" },
  { label: "Order Processing", email: "sasi@kchinnadurai.in", name: "Sasi" },
  { label: "Order Processing", email: "nithya@kchinnadurai.in", name: "Nithiya" },
  { label: "Order Processing", email: "kumutha@kchinnadurai.in", name: "Kumutha" },
  { label: "Video Editor", email: "sorimuthu@kchinnadurai.in", name: "Sori Muthu" },
  { label: "Camera Man", email: "sakthi@kchinnadurai.in", name: "Sakthi" },
];

export function LoginForm({ isDevFixture }: { isDevFixture: boolean }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (resetMode) {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) throw new Error(data.error || "Reset failed");
        pushToast("Password reset requested", {
          description: data.message,
          variant: "success",
        });
        setResetMode(false);
        setLoading(false);
      } else {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json()) as { error?: string; user?: { role_id: string } };
        if (!res.ok) throw new Error(data.error || "Sign in failed");
        router.push(
          data.user?.role_id === "creative_staff"
            ? "/tasks"
            : data.user?.role_id === "staff"
              ? "/workspace"
              : "/"
        );
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication error");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-between">
      {loading && <KcLoaderScreen label="Authenticating Session…" overlay />}
      <header className="border-b border-rule bg-surface px-4 py-3 sm:px-8 flex items-center justify-between">
        <BrandMark />
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          Internal Operations · IST (UTC+05:30)
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-8 sm:px-6">
        <div className="grid w-full grid-cols-1 border border-rule-strong bg-surface md:grid-cols-12">
          {/* Editorial Left Column */}
          <div className="border-b border-rule bg-panel p-6 md:col-span-5 md:border-b-0 md:border-r flex flex-col justify-between">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                Restricted Access
              </div>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink">
                Ecommerce Fulfillment &amp; Dispatch Ledger
              </h1>
              <p className="mt-3 text-[13px] leading-relaxed text-muted">
                Authorized personnel only. Public registration is disabled. Accounts are
                provisioned by the Team Lead for K. Chinnadurai &amp; Co.
              </p>
            </div>

            <div className="mt-6 border-t border-rule pt-4 space-y-1.5 font-mono text-[11px] text-muted">
              <div className="flex justify-between">
                <span>CHANNEL</span>
                <span className="text-ink">Shopify Admin GraphQL</span>
              </div>
              <div className="flex justify-between">
                <span>ALERTS</span>
                <span className="text-ink">Meta WhatsApp Cloud</span>
              </div>
              <div className="flex justify-between">
                <span>SCHEDULE</span>
                <span className="text-ink">09:00 – 18:30 IST</span>
              </div>
            </div>
          </div>

          {/* Auth Form Column */}
          <div className="p-6 sm:p-8 md:col-span-7">
            <div className="mb-5">
              <div className="editorial-label">
                {resetMode ? "Password Recovery" : "Operator Sign In"}
              </div>
              <h2 className="mt-1 text-lg font-semibold text-ink">
                {resetMode ? "Request password reset" : "Sign in to KC Order Desk"}
              </h2>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 border border-crimson/40 bg-crimson-soft px-3 py-2 text-[12px] text-crimson"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block editorial-label mb-1.5">
                  Company Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@kchinnadurai.in"
                    className="h-9 w-full border border-rule-strong bg-canvas pl-9 pr-3 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              {!resetMode && (
                <div>
                  <label htmlFor="password" className="block editorial-label mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
                    <input
                      id="password"
                      name="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="h-9 w-full border border-rule-strong bg-canvas pl-9 pr-3 text-[13px] text-ink outline-none focus:border-accent"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode((v) => !v);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink underline underline-offset-2"
                >
                  <KeyRound className="h-3 w-3" />
                  {resetMode ? "Back to sign in" : "Forgot password?"}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-9 items-center gap-2 bg-accent px-4 text-[13px] font-medium text-accent-ink hover:opacity-95 disabled:opacity-50"
                >
                  <span>{loading ? "Verifying…" : resetMode ? "Send Reset Link" : "Sign In"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>

            {isDevFixture && !resetMode && (
              <div className="mt-6 border-t border-rule pt-4">
                <div className="editorial-label mb-2">
                  Dev Fixture Quick-Fill (Isolated Local Mode Only)
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {DEV_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword("KcDesk!2026");
                      }}
                      className="flex items-center justify-between border border-rule bg-canvas px-2.5 py-1.5 text-left text-[11px] hover:border-accent hover:bg-panel"
                    >
                      <span className="font-medium text-ink truncate">{acc.name}</span>
                      <span className="font-mono text-[10px] text-muted shrink-0 ml-1">
                        {acc.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-rule bg-surface px-4 py-3 text-center font-mono text-[10px] text-muted">
        K. CHINNADURAI &amp; CO. · INTERNAL OPERATIONS PLATFORM · NO PUBLIC REGISTRATION
      </footer>
    </div>
  );
}
