"use client";

import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  PortalShell,
  PortalShellLoading,
  type PortalNavItem,
} from "@/features/portal/portal-shell";
import { Notice } from "@/features/portal/portal-ui";
import { RoleGate } from "@/features/portal/role-gate";
import { CoachProvider, useCoach } from "./coach-provider";
import { formatDate, formatTime } from "./coach-time";

const coachNav: readonly PortalNavItem[] = [
  { href: "/coach", label: "Today", icon: "home", exact: true },
  { href: "/coach/classes", label: "Classes", icon: "calendar" },
  { href: "/coach/students", label: "Students", icon: "people" },
  { href: "/coach/work", label: "My work", icon: "briefcase" },
  { href: "/coach/profile", label: "Profile", icon: "user" },
];

function CoachStatus() {
  const { queue, syncing, syncQueue, discardQueued, flash, setFlash, loadError, refresh, timeZone } =
    useCoach();
  const pending = queue.filter((item) => !item.lastError);

  useEffect(() => {
    if (!flash) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }, [flash]);
  const rejected = queue.filter((item) => item.lastError);

  return (
    <>
      {flash ? (
        <Notice
          tone={flash.tone}
          action={
            <button
              type="button"
              onClick={() => setFlash(null)}
              className="-my-1 min-h-8 rounded-lg px-2 text-xs font-semibold hover:bg-black/5"
            >
              Dismiss
            </button>
          }
        >
          {flash.message}
        </Notice>
      ) : null}
      {loadError ? (
        <Notice
          tone="error"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className="-my-1 min-h-8 rounded-lg px-2 text-xs font-semibold hover:bg-black/5"
            >
              Retry
            </button>
          }
        >
          {loadError}
        </Notice>
      ) : null}
      {pending.length > 0 ? (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#ffe1b8] bg-[#fff8ee] p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#8a4b00]">
              {pending.length} attendance {pending.length === 1 ? "save is" : "saves are"} waiting
              to sync
            </p>
            <p className="mt-0.5 text-xs leading-5 text-[#8a4b00]/80">
              Kept on this device. They sync automatically when you’re back online.
            </p>
          </div>
          <Button
            size="sm"
            disabled={syncing}
            onClick={() => void syncQueue({ includeFailed: false })}
          >
            {syncing ? "Syncing…" : "Sync now"}
          </Button>
        </div>
      ) : null}
      {rejected.map((item) => (
        <Notice
          key={item.sessionId}
          tone="error"
          action={
            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                onClick={() => void syncQueue({ includeFailed: true })}
                className="min-h-8 rounded-lg px-2 text-xs font-semibold hover:bg-black/5"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Discard the attendance saved offline for ${item.batchName}? This can’t be undone.`,
                    )
                  ) {
                    void discardQueued(item.sessionId);
                  }
                }}
                className="min-h-8 rounded-lg px-2 text-xs font-semibold hover:bg-black/5"
              >
                Discard
              </button>
            </div>
          }
        >
          <span className="font-semibold">
            {item.batchName}, {formatDate(item.startsAt, timeZone)} {formatTime(item.startsAt, timeZone)}
          </span>
          : attendance saved offline wasn’t accepted. {item.lastError}
        </Notice>
      ))}
    </>
  );
}

function CoachFrame({ children }: { children: ReactNode }) {
  const { user, announcements, announcementsLoaded } = useCoach();
  return (
    <PortalShell
      academyName={user.academyName}
      navItems={coachNav}
      noticesHref="/coach/notices"
      unreadCount={announcements.filter((item) => !item.readAt).length}
      unreadCountKnown={announcementsLoaded}
      offlineMessage="You’re offline. Attendance you save is kept on this device and syncs later."
    >
      <CoachStatus />
      {children}
    </PortalShell>
  );
}

export function CoachLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate
      role="coach"
      fallback={<PortalShellLoading navItems={coachNav} noticesHref="/coach/notices" label="Opening your classes…" />}
    >
      {(user) => (
        <CoachProvider user={user}>
          <CoachFrame>{children}</CoachFrame>
        </CoachProvider>
      )}
    </RoleGate>
  );
}
