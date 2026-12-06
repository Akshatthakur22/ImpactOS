"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  PortalShell,
  PortalShellLoading,
  type PortalNavItem,
} from "@/features/portal/portal-shell";
import { EmptyState, Notice, Panel, Spinner } from "@/features/portal/portal-ui";
import { RoleGate } from "@/features/portal/role-gate";
import { ParentProvider, useParent } from "./parent-provider";

const parentNav: readonly PortalNavItem[] = [
  { href: "/parent", label: "Today", icon: "home", exact: true },
  { href: "/parent/schedule", label: "Schedule", icon: "calendar" },
  { href: "/parent/attendance", label: "Attendance", icon: "check-circle" },
  { href: "/parent/progress", label: "Progress", icon: "chart" },
  { href: "/parent/payments", label: "Payments", icon: "wallet" },
  { href: "/parent/profile", label: "Profile", icon: "user" },
];

/** Switch between linked children on per-child pages. Hidden for single-child families. */
export function ChildSwitcher() {
  const { children, selectedChild, selectChild } = useParent();
  if (children.length < 2) return null;
  return (
    <div
      role="group"
      aria-label="Choose a child"
      className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1"
    >
      {children.map((child) => {
        const active = child.id === selectedChild?.id;
        return (
          <button
            key={child.id}
            type="button"
            aria-pressed={active}
            onClick={() => selectChild(child.id)}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${
              active
                ? "border-accent bg-accent text-white"
                : "border-line bg-white text-foreground hover:bg-surface-secondary"
            }`}
          >
            {child.firstName}
          </button>
        );
      })}
    </div>
  );
}

/** Wraps per-child pages: loading, errors, and the no-linked-children state. */
export function ChildPage({ children }: { children: ReactNode }) {
  const { loading, loadError, selectedChild } = useParent();
  if (loading) return <Spinner label="Loading your family account…" />;
  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!selectedChild) {
    return (
      <EmptyState
        icon="people"
        title="No children linked yet"
        detail="When the academy links your child to this account, their schedule, attendance, and progress appear here."
      />
    );
  }
  return (
    <>
      <ChildSwitcher />
      {children}
    </>
  );
}

/** Shown instead of attendance or progress while the selected child has no consent on record. */
export function ConsentRequired({ what }: { what: string }) {
  const { selectedChild } = useParent();
  const name = selectedChild?.firstName ?? "your child";
  return (
    <Panel>
      <h2 className="font-semibold">Consent needed to show {what}</h2>
      <p className="mt-1 text-sm leading-6 text-text-secondary">
        {selectedChild?.consentStatus === "revoked"
          ? `You withdrew consent for ${name}, so ${what} isn’t shown here.`
          : `${name}’s ${what} appears here once you give consent for the academy to process their information.`}
      </p>
      <Link
        href="/parent/profile/privacy"
        className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:opacity-90"
      >
        Review consent
      </Link>
    </Panel>
  );
}

function ParentFrame({ children }: { children: ReactNode }) {
  const { user, announcements, announcementsLoading, announcementsError } = useParent();
  return (
    <PortalShell
      academyName={user.academyName}
      navItems={parentNav}
      noticesHref="/parent/notices"
      unreadCount={announcements.filter((item) => !item.readAt).length}
      unreadCountKnown={!announcementsLoading && !announcementsError}
    >
      {children}
    </PortalShell>
  );
}

export function ParentLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate
      role="parent"
      fallback={<PortalShellLoading navItems={parentNav} noticesHref="/parent/notices" label="Opening your family account…" />}
    >
      {(user) => (
        <ParentProvider user={user}>
          <ParentFrame>{children}</ParentFrame>
        </ParentProvider>
      )}
    </RoleGate>
  );
}
