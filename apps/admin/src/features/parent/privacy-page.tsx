"use client";

import { useCallback, useEffect, useState } from "react";
import {
  GuardianConsentListSchema,
  type GuardianConsentRecord,
  type ParentStudent,
} from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { CONSENT_POLICY_VERSION, CONSENT_STATEMENT } from "@/lib/guardian-consent";
import { errorText, ignoreResponse } from "@/lib/portal-api";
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
import { useParent } from "./parent-provider";
import { academyDate } from "./parent-format";

const statusBadge = {
  granted: { tone: "active", label: "Consent given" },
  revoked: { tone: "withdrawn", label: "Withdrawn" },
  pending: { tone: "pending", label: "Consent needed" },
} as const;

function ChildConsent({
  child,
  records,
  onChanged,
}: {
  child: ParentStudent;
  records: GuardianConsentRecord[];
  onChanged: (status: "granted" | "revoked") => void;
}) {
  const { request, timeZone, user } = useParent();
  const status = child.consentStatus ?? "granted";
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = records[0];
  const checkboxId = `consent-${child.id}`;
  const date = (value: string) =>
    academyDate(value, timeZone, { day: "numeric", month: "short", year: "numeric" });

  async function withdraw() {
    if (
      !window.confirm(
        `Withdraw consent for ${child.firstName}? Their attendance and progress will no longer be shown in this app. You can give consent again later.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await request(`/parent/students/${child.id}/consent/withdraw`, ignoreResponse, {
        method: "POST",
      });
      onChanged("revoked");
    } catch (caught) {
      setError(errorText(caught, "Could not withdraw consent. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function grant() {
    if (!agreed) {
      setError("Tick the box to confirm before giving consent.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await request(`/parent/students/${child.id}/consent`, ignoreResponse, {
        method: "POST",
        body: JSON.stringify({ policyVersion: CONSENT_POLICY_VERSION, accepted: true }),
      });
      setAgreed(false);
      onChanged("granted");
    } catch (caught) {
      setError(errorText(caught, "Could not record your consent. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel as="article">
      <div className="flex items-center gap-3">
        <Initial name={child.firstName} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">
            {child.firstName} {child.lastName}
          </h2>
          {latest ? (
            <p className="text-xs text-text-secondary">
              {latest.status === "revoked" && latest.revokedAt
                ? `Withdrawn ${date(latest.revokedAt)}`
                : `Given ${date(latest.grantedAt)}`}{" "}
              · Policy {latest.policyVersion}
            </p>
          ) : null}
        </div>
        <StatusBadge status={statusBadge[status].tone} label={statusBadge[status].label} />
      </div>

      {status === "granted" ? (
        <>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            {user.academyName} can process {child.firstName}’s information to run their classes, and
            you can see their attendance and progress here.
          </p>
          <Button
            variant="outline"
            className="mt-3 w-full border-[#f6d4d1] text-[#a3271d] hover:bg-[#fff5f4]"
            disabled={busy}
            onClick={() => void withdraw()}
          >
            {busy ? "Withdrawing…" : "Withdraw consent"}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            {status === "revoked"
              ? `You withdrew consent, so ${child.firstName}’s attendance and progress are hidden here.`
              : `${child.firstName}’s attendance and progress appear here once you give consent.`}
          </p>
          <label
            htmlFor={checkboxId}
            className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-secondary p-3.5 text-sm leading-6 text-text-secondary"
          >
            <input
              id={checkboxId}
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>{CONSENT_STATEMENT}</span>
          </label>
          <Button className="mt-3 w-full" disabled={busy} onClick={() => void grant()}>
            {busy ? "Saving…" : "Give consent"}
          </Button>
        </>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-[#a3271d]">
          {error}
        </p>
      ) : null}
    </Panel>
  );
}

export function ParentPrivacyPage() {
  const { children, loading, request, user, setChildConsent, timeZone } = useParent();
  const [records, setRecords] = useState<GuardianConsentRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadRecords = useCallback(async () => {
    try {
      const result = await request("/parent/me/consents", GuardianConsentListSchema);
      setRecords(result.consents);
      setLoadError(null);
    } catch (caught) {
      setLoadError(errorText(caught, "Could not load your consent history."));
    }
  }, [request]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  return (
    <>
      <BackLink href="/parent/profile" label="Profile" />
      <PageHeading
        title="Privacy and consent"
        description={`Choose whether ${user.academyName} can process each child’s information.`}
      />
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {loading ? (
        <Spinner label="Loading…" />
      ) : children.length === 0 ? (
        <EmptyState
          icon="people"
          title="No children linked"
          detail="Contact the academy to link your child to this account."
        />
      ) : (
        <div className="space-y-3">
          {children.map((child) => (
            <ChildConsent
              key={child.id}
              child={child}
              records={(records ?? []).filter((record) => record.studentId === child.id)}
              onChanged={(status) => {
                setChildConsent(child.id, status);
                void loadRecords();
              }}
            />
          ))}
        </div>
      )}

      <p className="mt-5 text-sm leading-6 text-text-secondary">
        Withdrawing consent is saved to your account and hides that child’s attendance and progress
        in this app. It doesn’t delete records {user.academyName} already holds. To ask the academy
        to correct or delete your child’s information, contact them directly.
      </p>

      {records && records.length > 0 ? (
        <>
          <SectionHeading title="History" />
          <Panel className="p-0">
            <ul className="divide-y divide-line">
              {records.map((record) => (
                <li
                  key={record.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{record.studentName}</span>
                    <span className="text-text-secondary">
                      Given{" "}
                      {academyDate(record.grantedAt, timeZone, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {record.revokedAt
                        ? ` · withdrawn ${academyDate(record.revokedAt, timeZone, { day: "numeric", month: "short", year: "numeric" })}`
                        : ""}
                    </span>
                  </span>
                  <StatusBadge
                    status={
                      record.status === "granted"
                        ? "active"
                        : record.status === "revoked"
                          ? "withdrawn"
                          : "pending"
                    }
                    label={
                      record.status === "granted"
                        ? "Active"
                        : record.status === "revoked"
                          ? "Withdrawn"
                          : "Pending"
                    }
                  />
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}
    </>
  );
}
