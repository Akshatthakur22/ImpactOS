"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { homePathForRole } from "@/lib/role-home";
import { PortalSplash } from "@/features/portal/portal-splash";

/** Start URL for the installed app: send each signed-in role to its own workspace. */
export default function HomePage() {
  const router = useRouter();
  const { loading, user } = useAuth();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? homePathForRole(user.role) : "/login");
  }, [loading, user, router]);

  return <PortalSplash label="Opening SportDesk…" />;
}
