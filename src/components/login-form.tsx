"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, Store, MessageSquare, Clock } from "lucide-react";
import { motion } from "motion/react";
import { BrandMark } from "@/components/brand-mark";
import { KcLoaderScreen } from "@/components/kc-loader";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/primitives";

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
    <div className="flex min-h-screen flex-col justify-between bg-canvas text-ink">
      {loading && <KcLoaderScreen label="Authenticating session…" overlay />}

      <header className="flex items-center justify-between border-b border-rule bg-surface px-5 py-3.5 sm:px-8">
        <BrandMark />
        <span className="text-[12px] font-medium text-muted">
          Internal Operations · IST (UTC+05:30)
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-8 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="grid w-full grid-cols-1 overflow-hidden rounded-[20px] border border-rule bg-surface shadow-modal md:grid-cols-12"
        >
          {/* Welcome Column */}
          <div className="flex flex-col justify-between border-b border-rule bg-panel/70 p-6 sm:p-8 md:col-span-5 md:border-b-0 md:border-r">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
                <ShieldCheck className="h-3.5 w-3.5" />
                Authorized Workspace
              </span>
              <h1 className="mt-4 text-[22px] leading-tight">
                <span className="kc-wordmark-shine">KC Workspace</span>
                <span className="mt-1 block text-[14px] font-medium text-muted">
                  by Siva Keerthivasan
                </span>
              </h1>
              <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
                Unified Shopify order fulfillment, shared staff processing, WhatsApp Cloud reports, creative production, and team communication for K. Chinnadurai &amp; Co.
              </p>
            </div>

            <div className="mt-8 space-y-3 border-t border-rule pt-5 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted">
                  <Store className="h-3.5 w-3.5" /> Storefront
                </span>
                <span className="font-medium text-ink">Shopify GraphQL Admin</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted">
                  <MessageSquare className="h-3.5 w-3.5" /> Reporting
                </span>
                <span className="font-medium text-ink">Meta WhatsApp Cloud</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted">
                  <Clock className="h-3.5 w-3.5" /> Shift Hours
                </span>
                <span className="font-medium text-ink tabular-nums">09:00 – 18:30 IST</span>
              </div>
            </div>
          </div>

          {/* Auth Form Column */}
          <div className="p-6 sm:p-8 md:col-span-7">
            <div className="mb-6">
              <p className="text-[12px] font-medium text-accent">
                {resetMode ? "Password Recovery" : "Team Sign In"}
              </p>
              <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.015em] text-ink">
                {resetMode ? (
                  "Reset your password"
                ) : (
                  <>
                    Sign in to <span className="kc-wordmark-shine text-[17px]">KC Workspace</span>
                  </>
                )}
              </h2>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-[10px] border border-crimson/25 bg-crimson-soft px-3.5 py-2.5 text-[13px] text-crimson"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-[12px] font-medium text-ink">
                  Company Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@kchinnadurai.in"
                    className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas pl-9 pr-3 text-[13px] text-ink outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
                  />
                </div>
              </div>

              {!resetMode && (
                <div>
                  <label htmlFor="password" className="mb-1.5 block text-[12px] font-medium text-ink">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
                    <input
                      id="password"
                      name="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas pl-9 pr-3 text-[13px] text-ink outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode((v) => !v);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-ink"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{resetMode ? "Back to sign in" : "Forgot password?"}</span>
                </button>
                <Button type="submit" variant="primary" size="lg" disabled={loading}>
                  <span>{loading ? "Verifying…" : resetMode ? "Send Reset Link" : "Sign In"}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>

            {isDevFixture && !resetMode && (
              <div className="mt-6 border-t border-rule pt-5">
                <div className="mb-2.5 text-[11px] font-semibold text-muted">
                  Quick Fill Account (Local Dev Mode)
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
                      className="flex items-center justify-between rounded-[10px] border border-rule bg-canvas px-3 py-2 text-left text-[12px] transition-colors hover:border-accent/40 hover:bg-panel"
                    >
                      <span className="truncate font-medium text-ink">{acc.name}</span>
                      <span className="ml-2 shrink-0 text-[11px] text-muted">{acc.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </main>

      <footer className="border-t border-rule bg-surface px-4 py-3 text-center text-[11.5px] text-muted">
        © {new Date().getFullYear()} KC Workspace · All rights reserved by{" "}
        <span className="font-medium text-ink">Siva Keerthivasan &amp; KC IT Team</span>
      </footer>
    </div>
  );
}
