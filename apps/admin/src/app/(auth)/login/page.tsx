"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BrandError, BrandSplash } from "@/components/brand/animations";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { Icon } from "@/components/ui/icon";
import { useInstallState } from "@/features/pwa/install-prompt";
import { useAuth } from "@/hooks/use-auth";
import { homePathForRole } from "@/lib/role-home";
import { LOGIN_EMAIL_HINT_KEY } from "@/lib/login-hints";

export default function LoginPage() {
  const router = useRouter();
  const { login, loading, user } = useAuth();
  const install = useInstallState();
  // The fields are read on submit, not held in state: text typed before the page finishes loading
  // on a slow phone would otherwise be reset by the first re-render.
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Replays the error shake for each failed attempt. */
  const [errorCount, setErrorCount] = useState(0);

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "password-changed") {
      setNotice("Your password was changed. Sign in with your new password.");
    } else if (reason === "invite-redeemed") {
      setNotice("Parent access is ready. Sign in with the password you just chose.");
      try {
        const hint = window.sessionStorage.getItem(LOGIN_EMAIL_HINT_KEY);
        if (hint && emailRef.current) emailRef.current.value = hint;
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
      const signedIn = await login(emailRef.current?.value ?? "", passwordRef.current?.value ?? "");
      router.replace(homePathForRole(signedIn.role));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
      setErrorCount((count) => count + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden overflow-hidden bg-brand-ink px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-36 -top-28 h-[34rem] w-[34rem] rounded-full border border-white/[0.07]" />
        <div className="absolute -right-12 -top-4 h-[27rem] w-[27rem] rounded-full border border-white/[0.07]" />
        <div className="relative">
          <BrandSplash height={48} reversed />
        </div>
        <div className="relative max-w-xl pb-8">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
            Academy workspace
          </p>
          <h1 className="max-w-lg text-5xl font-semibold leading-[1.08] tracking-[-0.04em] xl:text-6xl">
            A clearer view of every training day.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-white/70">
            One trusted place for the people, sessions, and records that keep your academy moving.
          </p>
          <div className="mt-12 flex items-center gap-3 text-xs text-white/60">
            <span className="h-px w-10 bg-brand-red" />
            Built around the way your academy works
          </div>
        </div>
        <p className="relative text-xs text-white/45">Secure operations workspace · India</p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 lg:hidden">
            <BrandSplash height={40} />
          </div>
          <div className="mb-9">
            <p className="text-sm font-medium text-accent">Welcome back</p>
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
                ref={emailRef}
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
                ref={passwordRef}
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
                className="flex items-start gap-3 rounded-xl border border-[#f1d8d2] bg-[#fff7f5] px-4 py-3 text-sm text-[#984d3f]"
              >
                <BrandError key={errorCount} size={24} className="mt-px" />
                <span>{error}</span>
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
          {install.kind !== "installed" ? (
            <Link
              href="/install"
              className="mt-6 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold hover:bg-surface-secondary"
            >
              <Icon name="download" size={17} className="text-accent" />
              Install the app on your phone
            </Link>
          ) : null}
        </div>
      </section>
    </main>
  );
}
