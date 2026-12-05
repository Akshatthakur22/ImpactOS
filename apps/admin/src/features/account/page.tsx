"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAuth } from "@/hooks/use-auth";
import { usePortalRequest } from "@/lib/portal-api";
import { NotificationsCard } from "@/features/pwa/notifications-card";

/** Personal settings for owners and staff, available whatever their permissions. */
export default function AccountPage() {
  const { user } = useAuth();
  const request = usePortalRequest();
  if (!user) return null;

  return (
    <section className="sd-page">
      <PageHeader eyebrow="Your account" title="Account and notifications" description="Settings that apply to you on this device." />
      <div className="mt-8 grid max-w-3xl gap-5">
        <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Signed in as</p>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">Name</dt>
              <dd className="mt-1 font-medium">{user.displayName}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">Email</dt>
              <dd className="mt-1 truncate font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Role</dt>
              <dd className="mt-1 font-medium capitalize">{user.role}</dd>
            </div>
          </dl>
        </div>
        <NotificationsCard
          request={request}
          description="Get a notification on this device when a coach completes a class and submits attendance."
        />
      </div>
    </section>
  );
}
