"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ApiErrorSchema,
  ApiSuccessSchema,
  RedeemGuardianInviteRequestSchema,
  RedeemedGuardianInviteSchema,
} from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { API_BASE } from "@/lib/auth-api";
import { CONSENT_POLICY_VERSION, CONSENT_STATEMENT } from "@/lib/guardian-consent";
import { LOGIN_EMAIL_HINT_KEY } from "@/lib/login-hints";


export default function RedeemInvitePage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Academies can share a link like /invite#code=…; the fragment never reaches a server log.
  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
    if (code) {
      setToken(code);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!consent) {
      setError("Please confirm guardian consent to continue.");
      return;
    }
    const input = RedeemGuardianInviteRequestSchema.safeParse({
      token: token.trim(),
      password,
      consent: { policyVersion: CONSENT_POLICY_VERSION, accepted: true },
    });
    if (!input.success) {
      setError("Check the invite code and use a password of at least 14 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/parent-invites/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = ApiErrorSchema.safeParse(body);
        throw new Error(
          parsed.success ? parsed.data.error.message : "Could not activate parent access.",
        );
      }
      const { email } = ApiSuccessSchema(RedeemedGuardianInviteSchema).parse(body).data;
      try {
        window.sessionStorage.setItem(LOGIN_EMAIL_HINT_KEY, email);
      } catch {
        // Prefilling the email is a convenience only.
      }
      router.replace("/login?reason=invite-redeemed");
    } catch (caught) {
      setError(
        caught instanceof TypeError
          ? "Could not reach the academy server. Check your connection and try again."
          : caught instanceof Error
            ? caught.message
            : "Could not activate parent access.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-surface-secondary px-5 py-10">
      <section className="w-full max-w-md rounded-2xl border border-line bg-white p-7 sm:p-9">
        <p className="sd-eyebrow text-accent">Parent access</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-[-0.03em]">Link your child</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Enter the one-time code from your academy. If you already have a Sport Desk parent
          account, use your existing password.
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <FormField label="Invite code" htmlFor="invite-code">
            <Input
              id="invite-code"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="one-time-code"
              required
              minLength={32}
              maxLength={128}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Paste your invite code"
            />
          </FormField>
          <FormField label="Create or confirm password" htmlFor="invite-password">
            <Input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={14}
              maxLength={256}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 14 characters"
            />
          </FormField>
          <label
            htmlFor="invite-consent"
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-secondary p-3.5 text-sm leading-6 text-text-secondary"
          >
            <input
              id="invite-consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>{CONSENT_STATEMENT}</span>
          </label>
          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-[#f6d4d1] bg-[#fff5f4] px-4 py-3 text-sm text-[#a3271d]"
            >
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Activating…" : "Activate parent access"}
          </Button>
        </form>
        <Link
          href="/login"
          className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline"
        >
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
