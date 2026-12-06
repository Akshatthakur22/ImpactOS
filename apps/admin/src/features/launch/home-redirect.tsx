"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { homePathForRole } from "@/lib/role-home";
import { PortalSplash } from "@/features/portal/portal-splash";

/** First launch (or after sign-out): wait for the session check, then open the right place. */
export function HomeRedirect() {
  const router = useRouter();
  const { loading, user } = useAuth();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? homePathForRole(user.role) : "/login");
  }, [loading, user, router]);

  return <PortalSplash label="Opening Sport Desk…" />;
}
