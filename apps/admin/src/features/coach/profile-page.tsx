"use client";

import { useState, type FormEvent } from "react";
import { UpdateCoachProfileRequestSchema } from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/hooks/use-auth";
import { errorText, ignoreResponse } from "@/lib/portal-api";
import { ChangePasswordForm } from "@/features/portal/change-password-form";
import { Initial, Notice, PageHeading, Panel, SectionHeading } from "@/features/portal/portal-ui";
import { useSignOut } from "@/features/portal/use-sign-out";
import { InstallCard } from "@/features/pwa/install-card";
import { NotificationsCard } from "@/features/pwa/notifications-card";
import { useCoach } from "./coach-provider";

export default function CoachProfilePage() {
  const { user, request, queue } = useCoach();
  const { updateUser } = useAuth();
  const { signOut, signingOut } = useSignOut();
  const [name, setName] = useState(user.displayName);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const input = UpdateCoachProfileRequestSchema.safeParse({ displayName: name });
    if (!input.success) {
      setMessage({ tone: "error", text: "Enter a name of at least 2 characters." });
      return;
    }
    setSaving(true);
    try {
      await request("/coach/me/profile", ignoreResponse, {
        method: "PUT",
        body: JSON.stringify(input.data),
      });
      updateUser({ displayName: input.data.displayName });
      setMessage({ tone: "success", text: "Your name is updated." });
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not update your name.") });
    } finally {
      setSaving(false);
    }
  }

  function handleSignOut() {
    if (
      queue.length > 0 &&
      !window.confirm(
        `${queue.length} attendance ${queue.length === 1 ? "save hasn’t" : "saves haven’t"} synced yet. They stay on this device and sync the next time you sign in here. Sign out anyway?`,
      )
    ) {
      return;
    }
    void signOut();
  }

  return (
    <>
      <PageHeading title="Profile" />
      <Panel className="flex items-center gap-4 p-5">
        <Initial name={user.displayName} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{user.displayName}</p>
          <p className="truncate text-sm text-text-secondary">{user.email}</p>
          <p className="text-sm text-text-secondary">Coach · {user.academyName}</p>
        </div>
      </Panel>

      <div className="mt-3 space-y-3">
        <NotificationsCard
          request={request}
          description="Get a reminder 30 minutes before each of your classes starts, and hear about academy notices for coaches."
          types={[
            { key: "classReminders", label: "Class reminders" },
            { key: "notices", label: "Academy notices" },
          ]}
        />
        <InstallCard />
      </div>

      <SectionHeading title="Your name" />
      <Panel>
        <form className="space-y-4" onSubmit={handleSaveName}>
          <FormField label="Display name" htmlFor="coach-name">
            <Input
              id="coach-name"
              autoComplete="name"
              maxLength={160}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
          {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
          <Button type="submit" variant="outline" className="w-full" disabled={saving}>
            {saving ? "Saving…" : "Save name"}
          </Button>
        </form>
      </Panel>

      <SectionHeading title="Pay and payouts" />
      <Panel className="flex gap-3 text-sm leading-6 text-text-secondary">
        <Icon name="wallet" size={18} className="mt-1 shrink-0 text-muted" />
        Pay, allowances, and payouts are handled by the academy office. Contact them with any
        questions.
      </Panel>

      <SectionHeading title="Password" />
      <Panel>
        <ChangePasswordForm />
      </Panel>

      <Button
        variant="outline"
        className="mt-7 w-full border-[#f6d4d1] text-[#a3271d] hover:bg-[#fff5f4]"
        disabled={signingOut}
        onClick={handleSignOut}
      >
        <Icon name="log-out" size={17} />
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}
