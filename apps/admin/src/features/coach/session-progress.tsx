"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ProgressEntrySchema,
  RecordProgressRequestSchema,
  type ProgressEntry,
  type SessionRoster,
} from "@sportdesk/contracts";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorText, ignoreResponse } from "@/lib/portal-api";
import { Notice, Panel, SectionHeading, TextArea } from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";

/**
 * Sport-labelled assessments and notes for a class. Entries are private to coaches and the
 * academy unless the coach explicitly shares them with the student's parent or guardian.
 */
export function SessionProgress({
  sessionId,
  students,
}: {
  sessionId: string;
  students: SessionRoster["students"];
}) {
  const { request } = useCoach();
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [studentId, setStudentId] = useState("");
  const [assessmentName, setAssessmentName] = useState("");
  const [value, setValue] = useState("");
  const [coachNote, setCoachNote] = useState("");
  const [parentVisible, setParentVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await request(
        `/coach/sessions/${sessionId}/progress`,
        z.object({ entries: ProgressEntrySchema.array() }),
      );
      setEntries(result.entries);
    } catch {
      // Earlier entries are context only; recording a new one still works without them.
    }
  }, [request, sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const input = RecordProgressRequestSchema.safeParse({
      studentId,
      assessmentName,
      ...(value.trim() ? { value } : {}),
      ...(coachNote.trim() ? { coachNote } : {}),
      parentVisible,
    });
    if (!input.success) {
      setMessage({
        tone: "error",
        text: input.error.issues[0]?.message.includes("result or a coach note")
          ? "Add a result or a note."
          : "Choose a student and name the skill or assessment (at least 2 characters).",
      });
      return;
    }
    setSaving(true);
    try {
      await request(`/coach/sessions/${sessionId}/progress`, ignoreResponse, {
        method: "POST",
        body: JSON.stringify(input.data),
      });
      setAssessmentName("");
      setValue("");
      setCoachNote("");
      setParentVisible(false);
      setMessage({
        tone: "success",
        text: input.data.parentVisible
          ? "Progress saved and shared with the family."
          : "Progress saved. Only coaches and the academy can see it.",
      });
      await load();
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not save this progress entry.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SectionHeading title="Student progress" />
      <Panel>
        {/* Closed by default: most classes need attendance only, so the form stays out of the way. */}
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">
            Add a progress note
          </summary>
          <form className="mt-3 space-y-4" onSubmit={handleSubmit}>
            <FormField label="Student" htmlFor="progress-student">
              <select
                id="progress-student"
                required
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
                className="student-select flex h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-foreground shadow-sm outline-none focus:border-accent"
              >
                <option value="">Choose a student</option>
                {students.map((student) => (
                  <option key={student.studentId} value={student.studentId}>
                    {student.studentName}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Skill or assessment" htmlFor="progress-name">
              <Input
                id="progress-name"
                required
                maxLength={100}
                value={assessmentName}
                onChange={(event) => setAssessmentName(event.target.value)}
                placeholder="For example, 50 m sprint or forehand rally"
              />
            </FormField>
            <FormField label="Result (optional)" htmlFor="progress-value">
              <Input
                id="progress-value"
                maxLength={120}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="For example, 8.4 s or 12 in a row"
              />
            </FormField>
            <FormField label="Note (optional)" htmlFor="progress-note">
              <TextArea
                id="progress-note"
                rows={3}
                maxLength={1000}
                value={coachNote}
                onChange={(event) => setCoachNote(event.target.value)}
                placeholder="What went well and what to work on next"
              />
            </FormField>
            <label
              htmlFor="progress-share"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-secondary p-3.5 text-sm leading-6"
            >
              <input
                id="progress-share"
                type="checkbox"
                checked={parentVisible}
                onChange={(event) => setParentVisible(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
              <span>
                <span className="font-semibold">Share with the family</span>
                <span className="block text-text-secondary">
                  The student’s parent or guardian can see this entry and gets a notification.
                </span>
              </span>
            </label>
            {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
            <Button type="submit" className="w-full" disabled={saving || students.length === 0}>
              {saving ? "Saving progress…" : "Save progress"}
            </Button>
          </form>
        </details>
      </Panel>

      {entries.length ? (
        <ul className="mt-3 space-y-2">
          {entries.map((entry) => (
            <li key={entry.id}>
              <Panel as="div" className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold">{entry.studentName}</p>
                  <StatusBadge
                    status={entry.parentVisible ? "published" : "draft"}
                    label={entry.parentVisible ? "Shared" : "Private"}
                  />
                </div>
                <p className="mt-1 text-sm">
                  {entry.assessmentName}
                  {entry.value ? ` · ${entry.value}` : ""}
                </p>
                {entry.coachNote ? (
                  <p className="mt-1 text-sm leading-6 text-text-secondary">{entry.coachNote}</p>
                ) : null}
              </Panel>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
