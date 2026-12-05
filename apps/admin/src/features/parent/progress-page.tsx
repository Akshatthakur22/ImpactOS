"use client";

import { EmptyState, Notice, PageHeading, Panel, SectionHeading, Spinner } from "@/features/portal/portal-ui";
import { ChildPage, ConsentRequired } from "./parent-layout";
import { useParent } from "./parent-provider";
import { academyDate } from "./parent-format";

export default function ParentProgressPage() {
  const { progress, sections, timeZone, selectedChild, consentRequired } = useParent();
  const [latest, ...earlier] = progress;

  return (
    <>
      <PageHeading title="Progress" description="Assessments and notes coaches have shared with you." />
      <ChildPage>
        {consentRequired ? (
          <ConsentRequired what="progress updates" />
        ) : sections.progress.loading ? (
          <Spinner label="Loading progress…" />
        ) : sections.progress.error ? (
          <Notice tone="error">{sections.progress.error}</Notice>
        ) : !latest ? (
          <EmptyState
            icon="sparkle"
            title="No shared progress yet"
            detail={`When a coach shares an assessment or note about ${selectedChild?.firstName ?? "your child"}, it will appear here.`}
          />
        ) : (
          <>
            <Panel className="border-accent p-5">
              <p className="sd-eyebrow text-accent">Latest update</p>
              <h2 className="mt-2 text-lg font-semibold">{latest.assessmentName}</h2>
              {latest.value ? <p className="mt-1 text-2xl font-bold tracking-tight">{latest.value}</p> : null}
              {latest.coachNote ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{latest.coachNote}</p>
              ) : null}
              <p className="mt-3 text-sm text-text-secondary">
                {latest.sportName} · {latest.coachName} ·{" "}
                {academyDate(latest.createdAt, timeZone, { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </Panel>
            {earlier.length ? (
              <>
                <SectionHeading title="Earlier updates" action={{ label: `${progress.length} in total` }} />
                <ol className="space-y-2">
                  {earlier.map((entry) => (
                    <li key={entry.id}>
                      <Panel as="div">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                          {academyDate(entry.createdAt, timeZone, { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                        <p className="mt-1 font-semibold">
                          {entry.assessmentName}
                          {entry.value ? ` · ${entry.value}` : ""}
                        </p>
                        <p className="text-sm text-text-secondary">
                          {entry.sportName} · {entry.coachName}
                        </p>
                        {entry.coachNote ? (
                          <p className="mt-1.5 whitespace-pre-line text-sm leading-6">{entry.coachNote}</p>
                        ) : null}
                      </Panel>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
          </>
        )}
      </ChildPage>
    </>
  );
}
