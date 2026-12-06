"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { PublicUser, UserRole } from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { homePathForRole } from "@/lib/role-home";
import { BrandMark, PortalSplash } from "./portal-splash";

/**
 * Client-side routing guard for a role portal. This only decides what to render; the API
 * enforces every role and academy permission on each request.
 */
export function RoleGate({
  role,
  children,
  fallback,
}: {
  role: UserRole;
  children: (user: PublicUser) => ReactNode;
  /** Shown while the session is checked; defaults to the launch screen. */
  fallback?: ReactNode;
}) {
  const router = useRouter();
  const { loading, user, sessionRestoreError, refreshSession } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user && !sessionRestoreError) router.replace("/login");
    if (user && user.role !== role) router.replace(homePathForRole(user.role));
  }, [loading, user, sessionRestoreError, role, router]);

  if (!user && sessionRestoreError && !loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-surface-secondary px-6">
        <div className="w-full max-w-sm rounded-[20px] border border-line bg-white p-7 text-center">
          <div className="flex justify-center">
            <BrandMark />
          </div>
          <h1 className="mt-5 text-lg font-semibold">
            {typeof navigator !== "undefined" && !navigator.onLine
              ? "You’re offline"
              : "Could not restore your session"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            {typeof navigator !== "undefined" && !navigator.onLine
              ? "Sport Desk needs the internet to check your sign-in. Reconnect and try again."
              : sessionRestoreError}
          </p>
          <Button
            className="mt-6 w-full"
            onClick={() => void refreshSession().catch(() => undefined)}
          >
            Try again
          </Button>
          <Button
            className="mt-3 w-full"
            variant="outline"
            onClick={() => router.replace("/login")}
          >
            Go to sign in
          </Button>
        </div>
      </main>
    );
  }

  if (loading || !user || user.role !== role) {
    return fallback ?? <PortalSplash label="Loading your workspace…" />;
  }

  return <>{children(user)}</>;
}
