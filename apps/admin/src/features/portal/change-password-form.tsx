"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChangePasswordRequestSchema, UpdatedRecordSchema } from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useAuth } from "@/hooks/use-auth";
import { errorText, usePortalRequest } from "@/lib/portal-api";
import { Notice } from "./portal-ui";

/**
 * Changing a password revokes every session for the account on the server, including this one,
 * so a successful change always ends with signing in again.
 */
export function ChangePasswordForm() {
  const router = useRouter();
  const request = usePortalRequest();
  const { logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const input = ChangePasswordRequestSchema.safeParse({ currentPassword, newPassword });
    if (!input.success) {
      setError("Enter your current password and a new password of at least 14 characters.");
      return;
    }
    setSaving(true);
    try {
      await request("/auth/password/change", UpdatedRecordSchema, {
        method: "POST",
        body: JSON.stringify(input.data),
      });
    } catch (caught) {
      setError(errorText(caught, "Could not change your password."));
      setSaving(false);
      return;
    }
    // The server has already revoked this session; clear local state and sign in again.
    await logout().catch(() => undefined);
    router.replace("/login?reason=password-changed");
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <p className="text-sm leading-6 text-text-secondary">
        Use at least 14 characters. You’ll be signed out on all devices and asked to sign in again.
      </p>
      <FormField label="Current password" htmlFor="current-password">
        <Input
          id="current-password"
          type="password"
          autoComplete="current-password"
          maxLength={256}
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </FormField>
      <FormField label="New password" htmlFor="new-password">
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={14}
          maxLength={256}
          required
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
      </FormField>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Changing password…" : "Change password"}
      </Button>
    </form>
  );
}
