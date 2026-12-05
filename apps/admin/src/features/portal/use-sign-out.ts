"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { usePortalRequest } from "@/lib/portal-api";
import { releasePushOnSignOut } from "@/features/pwa/push-notifications";

/** Sign out of a portal and return to the sign-in page, even if the server can’t be reached. */
export function useSignOut(beforeSignOut?: () => Promise<void>) {
  const router = useRouter();
  const { logout } = useAuth();
  const request = usePortalRequest();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await beforeSignOut?.();
      // Stop this device showing the person's notifications once they have signed out.
      await releasePushOnSignOut(request);
    } catch {
      // Device clean-up is best effort; signing out must still complete.
    }
    await logout().catch(() => undefined);
    router.replace("/login");
  }, [beforeSignOut, logout, request, router]);

  return { signOut, signingOut };
}
