"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { UpdateParentProfileRequestSchema, UpdatedRecordSchema } from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/use-auth";
import { errorText } from "@/lib/portal-api";
import { ChangePasswordForm } from "@/features/portal/change-password-form";
import {
  BackLink,
  EmptyState,
  Initial,
  Notice,
  PageHeading,
  Panel,
  SectionHeading,
  Spinner,
} from "@/features/portal/portal-ui";
import { useSignOut } from "@/features/portal/use-sign-out";
import { InstallCard } from "@/features/pwa/install-card";
import { NotificationsCard } from "@/features/pwa/notifications-card";
import { useParent } from "./parent-provider";

function SettingsLink({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-surface-secondary">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-text-secondary">{detail}</span>
      </span>
      <Icon name="chevron-right" size={18} className="text-muted" />
    </Link>
  );
}

export function ParentProfilePage() {
  const { user, profile, children, selectChild, loading, request } = useParent();
  const { signOut, signingOut } = useSignOut();
  const name = profile?.displayName ?? user.displayName;

  return (
    <>
      <PageHeading title="Profile" />
      <Panel className="flex items-center gap-4 p-5">
        <Initial name={name} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{name}</p>
          <p className="truncate text-sm text-text-secondary">{user.email}</p>
          <p className="text-sm text-text-secondary">Parent or guardian · {user.academyName}</p>
        </div>
      </Panel>

      <div className="mt-3 space-y-3">
        <NotificationsCard
          request={request}
          description="Hear about attendance, progress updates, and academy notices as they’re shared."
          types={[
            { key: "notices", label: "Academy notices" },
            { key: "attendance", label: "Attendance recorded" },
            { key: "progress", label: "Progress updates from coaches" },
          ]}
        />
        <InstallCard />
      </div>

      <SectionHeading title="Children" action={{ label: `${children.length} linked` }} />
      {loading ? (
        <Spinner label="Loading…" />
      ) : children.length ? (
        <Panel className="divide-y divide-line p-0">
          {children.map((child) => (
            <Link
              key={child.id}
              href="/parent/profile/children"
              onClick={() => selectChild(child.id)}
              className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-surface-secondary"
            >
              <Initial name={child.firstName} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {child.firstName} {child.lastName}
                </span>
                <span className="block truncate text-sm text-text-secondary">
                  {child.batchNames.join(" · ") || "No current batch"}
                </span>
              </span>
              <Icon name="chevron-right" size={18} className="text-muted" />
            </Link>
          ))}
        </Panel>
      ) : (
        <Panel className="text-sm text-text-secondary">No children are linked to this account yet.</Panel>
      )}

      <SectionHeading title="Account" />
      <Panel className="divide-y divide-line p-0">
        <SettingsLink href="/parent/profile/details" title="Your details" detail="Name, phone, and email" />
        <SettingsLink href="/parent/profile/security" title="Password" detail="Change your password" />
        <SettingsLink
          href="/parent/profile/privacy"
          title="Privacy and consent"
          detail="Give or withdraw consent for each child"
        />
        <SettingsLink href="/parent/notices" title="Notices" detail="Announcements from the academy" />
      </Panel>

      <p className="mt-5 text-sm leading-6 text-text-secondary">
        Need help with your account? Contact {user.academyName}.
      </p>

      <Button
        variant="outline"
        className="mt-5 w-full border-[#f6d4d1] text-[#a3271d] hover:bg-[#fff5f4]"
        disabled={signingOut}
        onClick={() => void signOut()}
      >
        <Icon name="log-out" size={17} />
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}

export function ParentDetailsPage() {
  const { user, profile, request, setProfileName } = useParent();
  const { updateUser } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? user.displayName);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (profile) setName(profile.displayName);
  }, [profile]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const input = UpdateParentProfileRequestSchema.safeParse({ displayName: name });
    if (!input.success) {
      setMessage({ tone: "error", text: "Enter your name." });
      return;
    }
    setSaving(true);
    try {
      await request("/parent/me/profile", UpdatedRecordSchema, {
        method: "PATCH",
        body: JSON.stringify(input.data),
      });
      setProfileName(input.data.displayName);
      updateUser({ displayName: input.data.displayName });
      setMessage({ tone: "success", text: "Your details are saved." });
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not save your details.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <BackLink href="/parent/profile" label="Profile" />
      <PageHeading title="Your details" />
      <Panel>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <FormField label="Full name" htmlFor="parent-name">
            <Input
              id="parent-name"
              autoComplete="name"
              maxLength={160}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
          <div className="text-sm">
            <p className="font-medium">Mobile number</p>
            <p className="mt-1 text-text-secondary">{profile?.phone || "Not provided"}</p>
            <p className="mt-1 text-xs leading-5 text-text-secondary">
              To change a registered number, contact the academy so they can verify it.
            </p>
          </div>
          <div className="text-sm">
            <p className="font-medium">Email</p>
            <p className="mt-1 text-text-secondary">{user.email}</p>
          </div>
          {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? "Saving…" : "Save details"}
          </Button>
        </form>
      </Panel>
    </>
  );
}

export function ParentChildrenPage() {
  const { children, selectedChild, selectChild, user, loading } = useParent();
  if (loading) return <Spinner label="Loading…" />;
  return (
    <>
      <BackLink href="/parent/profile" label="Profile" />
      <PageHeading title="Children" description="Student details held by the academy." />
      {children.length > 1 ? (
        <div role="group" aria-label="Choose a child" className="mb-4 flex flex-wrap gap-2">
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              aria-pressed={child.id === selectedChild?.id}
              onClick={() => selectChild(child.id)}
              className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${
                child.id === selectedChild?.id
                  ? "border-accent bg-accent text-white"
                  : "border-line bg-white hover:bg-surface-secondary"
              }`}
            >
              {child.firstName}
            </button>
          ))}
        </div>
      ) : null}
      {!selectedChild ? (
        <EmptyState icon="people" title="No children linked" detail="Contact the academy to link your child to this account." />
      ) : (
        <>
          <Panel className="p-5">
            <div className="flex items-center gap-4">
              <Initial name={selectedChild.firstName} size="lg" />
              <div className="min-w-0">
                <p className="text-lg font-semibold">
                  {selectedChild.firstName} {selectedChild.lastName}
                </p>
                <p className="text-sm text-text-secondary">
                  {selectedChild.batchNames.join(" · ") || "No current batch"}
                </p>
              </div>
            </div>
            <div className="mt-3">
              <StatusBadge status={selectedChild.status} />
            </div>
            <p className="mt-4 rounded-xl bg-surface-secondary p-3.5 text-sm leading-6 text-text-secondary">
              Names and enrollment details are managed by the academy. To request a correction,
              contact {user.academyName}.
            </p>
          </Panel>
          <SectionHeading title={`${selectedChild.firstName}’s information`} />
          <Panel className="divide-y divide-line p-0">
            <SettingsLink href="/parent/schedule" title="Schedule" detail="Weekly class times" />
            <SettingsLink href="/parent/attendance" title="Attendance" detail="Classes attended and missed" />
            <SettingsLink href="/parent/progress" title="Progress" detail="Updates shared by coaches" />
            <SettingsLink href="/parent/payments" title="Payments" detail="Statements and receipts" />
          </Panel>
        </>
      )}
    </>
  );
}

export function ParentSecurityPage() {
  return (
    <>
      <BackLink href="/parent/profile" label="Profile" />
      <PageHeading title="Password" />
      <Panel>
        <ChangePasswordForm />
      </Panel>
    </>
  );
}
