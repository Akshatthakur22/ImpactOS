"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CoachStudentFeedbackRequestSchema,
  CoachStudentFeedbackSchema,
  CoachStudentHistorySchema,
  type CoachStudentFeedback,
  type CoachStudentHistory,
} from "@sportdesk/contracts";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorText, ignoreResponse } from "@/lib/portal-api";
import {
  BackLink,
  EmptyState,
  Initial,
  Notice,
  Panel,
  SectionHeading,
  Spinner,
  TextArea,
} from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";
import { currentWeekStart, formatDate } from "./coach-time";

export default function CoachStudentPage({ studentId }: { studentId: string }) {
  const { request, students, timeZone, loading: workspaceLoading } = useCoach();
  const student = students.find((item) => item.studentId === studentId) ?? null;
  const [feedback, setFeedback] = useState<CoachStudentFeedback[]>([]);
  const [history, setHistory] = useState<CoachStudentHistory | null>(null);
  const [performance, setPerformance] = useState("");
  const [guidance, setGuidance] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const weekOf = currentWeekStart(timeZone);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [feedbackResult, historyResult] = await Promise.all([
        request(
          `/coach/students/${studentId}/feedback`,
          z.object({ feedback: CoachStudentFeedbackSchema.array() }),
        ),
        request(`/coach/students/${studentId}/history`, CoachStudentHistorySchema),
      ]);
      setFeedback(feedbackResult.feedback);
      setHistory(historyResult);
      const thisWeek = feedbackResult.feedback.find((item) => item.weekOf === weekOf);
      setPerformance(thisWeek?.performance ?? "");
      setGuidance(thisWeek?.guidance ?? "");
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not load this student.") });
    } finally {
      setLoading(false);
    }
  }, [request, studentId, weekOf]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const input = CoachStudentFeedbackRequestSchema.safeParse({ weekOf, performance, guidance });
    if (!input.success) {
      setMessage({ tone: "error", text: "Add a note about this week’s performance." });
      return;
    }
    setSaving(true);
    try {
      await request(`/coach/students/${studentId}/feedback`, ignoreResponse, {
        method: "PUT",
        body: JSON.stringify(input.data),
      });
      setMessage({ tone: "success", text: "Weekly note saved." });
      await load();
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not save this note.") });
    } finally {
      setSaving(false);
    }
  }

  if (workspaceLoading) return <Spinner label="Loading student…" />;
  if (!student) {
    return (
      <>
        <BackLink href="/coach/students" label="Students" />
        <EmptyState icon="people" title="Student not found" detail="This student isn’t in a batch you coach." />
      </>
    );
  }

  const attendance = history?.attendance ?? [];
  const counts = {
    present: attendance.filter((item) => item.status === "present").length,
    late: attendance.filter((item) => item.status === "late").length,
    absent: attendance.filter((item) => item.status === "absent").length,
    excused: attendance.filter((item) => item.status === "excused").length,
  };

  return (
    <>
      <BackLink href="/coach/students" label="Students" />
      <Panel className="flex items-center gap-4 p-5">
        <Initial name={student.studentName} size="lg" />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">{student.studentName}</h1>
          <p className="text-sm text-text-secondary">
            {student.batches.map((batch) => batch.name).join(" · ")}
          </p>
        </div>
      </Panel>

      {message ? <div className="mt-4"><Notice tone={message.tone}>{message.text}</Notice></div> : null}

      <SectionHeading title="This week’s note" />
      <Panel>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <p className="text-sm leading-6 text-text-secondary">
            Weekly notes are for coaches and the academy, and aren’t shared with the family. To
            share progress with a parent, add it from a class.
          </p>
          <FormField label="Performance" htmlFor="feedback-performance">
            <TextArea
              id="feedback-performance"
              rows={3}
              maxLength={1200}
              required
              value={performance}
              onChange={(event) => setPerformance(event.target.value)}
              placeholder="How did training go this week?"
            />
          </FormField>
          <FormField label="Focus for next week (optional)" htmlFor="feedback-guidance">
            <TextArea
              id="feedback-guidance"
              rows={2}
              maxLength={1200}
              value={guidance}
              onChange={(event) => setGuidance(event.target.value)}
              placeholder="What should they work on next?"
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={saving || loading}>
            {saving ? "Saving note…" : "Save weekly note"}
          </Button>
        </form>
      </Panel>

      <SectionHeading title="Attendance" action={{ label: `${attendance.length} recorded` }} />
      {loading ? (
        <Spinner label="Loading history…" />
      ) : attendance.length ? (
        <Panel>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {(
              [
                ["Present", counts.present],
                ["Late", counts.late],
                ["Absent", counts.absent],
                ["Excused", counts.excused],
              ] as const
            ).map(([label, count]) => (
              <div key={label} className="rounded-xl bg-surface-secondary py-2.5">
                <dt className="text-xs text-text-secondary">{label}</dt>
                <dd className="text-lg font-bold">{count}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-3 divide-y divide-line">
            {attendance.slice(0, 8).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">
                  {item.batchName}
                  <span className="text-text-secondary"> · {formatDate(item.scheduledStart, timeZone)}</span>
                </span>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <EmptyState icon="check-circle" title="No attendance yet" detail="Attendance appears after classes are recorded." />
      )}

      <SectionHeading title="Earlier notes" />
      {feedback.filter((item) => item.weekOf !== weekOf).length ? (
        <ul className="space-y-2">
          {feedback
            .filter((item) => item.weekOf !== weekOf)
            .map((item) => (
              <li key={item.id}>
                <Panel as="div">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Week of {item.weekOf} · {item.coachName}
                  </p>
                  <p className="mt-1.5 text-sm leading-6">{item.performance}</p>
                  {item.guidance ? (
                    <p className="mt-1 text-sm leading-6 text-text-secondary">Focus: {item.guidance}</p>
                  ) : null}
                </Panel>
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-sm text-text-secondary">No notes from earlier weeks.</p>
      )}
    </>
  );
}
