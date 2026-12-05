"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useAuth } from "@/hooks/use-auth";
import { homePathForRole } from "@/lib/role-home";
import { LOGIN_EMAIL_HINT_KEY } from "@/lib/login-hints";

export default function LoginPage() {
  const router = useRouter();
  const { login, loading, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "password-changed") {
      setNotice("Your password was changed. Sign in with your new password.");
    } else if (reason === "invite-redeemed") {
      setNotice("Parent access is ready. Sign in with the password you just chose.");
      try {
        const hint = window.sessionStorage.getItem(LOGIN_EMAIL_HINT_KEY);
        if (hint) setEmail(hint);
        window.sessionStorage.removeItem(LOGIN_EMAIL_HINT_KEY);
      } catch {
        // Storage can be unavailable in private browsing.
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && user) router.replace(homePathForRole(user.role));
  }, [loading, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const signedIn = await login(email, password);
      router.replace(homePathForRole(signedIn.role));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden overflow-hidden bg-[#133c3b] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-36 -top-28 h-[34rem] w-[34rem] rounded-full border border-white/10" />
        <div className="absolute -right-12 -top-4 h-[27rem] w-[27rem] rounded-full border border-white/10" />
        <div className="absolute -bottom-36 -left-24 h-[30rem] w-[30rem] rounded-full bg-[#236d64]/40 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white text-sm font-black text-[#133c3b]">
            SD
          </div>
          <span className="text-lg font-semibold tracking-tight">SportDesk</span>
        </div>
        <div className="relative max-w-xl pb-8">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-[#9fd1c9]">
              SportDesk · Academy workspace
          </p>
          <h1 className="max-w-lg text-5xl font-semibold leading-[1.08] tracking-[-0.04em] xl:text-6xl">
            A clearer view of every training day.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-white/70">
            One trusted place for the people, sessions, and records that keep your academy moving.
          </p>
          <div className="mt-12 flex items-center gap-3 text-xs text-white/60">
            <span className="h-px w-10 bg-[#9fd1c9]" />
            Built around the way your academy works
          </div>
        </div>
        <p className="relative text-xs text-white/45">Secure operations workspace · India</p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#133c3b] text-sm font-black text-white">
              SD
            </div>
            <span className="text-lg font-semibold tracking-tight">SportDesk</span>
          </div>
          <div className="mb-9">
            <p className="text-sm font-medium text-[#176e67]">Welcome back</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.035em]">
              Sign in to your workspace
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              Use the account provided by your academy administrator.
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <FormField label="Email address" htmlFor="login-email">
              <Input
                id="login-email"
                autoComplete="username"
                autoCapitalize="none"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@academy.com"
              />
            </FormField>
            <FormField label="Password" htmlFor="login-password">
              <Input
                id="login-password"
                autoComplete="current-password"
                type="password"
                required
                maxLength={256}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
              />
            </FormField>
            {notice && !error && (
              <p
                role="status"
                className="rounded-xl border border-[#cdebd5] bg-[#f1fbf3] px-4 py-3 text-sm text-[#1d6b31]"
              >
                {notice}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[#f1d8d2] bg-[#fff7f5] px-4 py-3 text-sm text-[#984d3f]"
              >
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting || loading}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-8 text-center text-xs leading-5 text-muted">
            Need access? Contact your academy administrator.
          </p>
          <p className="mt-3 text-center text-xs leading-5">
            <Link href="/forgot-password" className="font-semibold text-accent hover:underline">
              Forgot your password?
            </Link>
          </p>
          <p className="mt-3 text-center text-xs leading-5">
            <Link href="/invite" className="font-semibold text-accent hover:underline">
              Have a parent invite code?
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
