"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { EmptyState, Initial, LinkPanel, PageHeading, Spinner } from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";

export default function CoachStudentsPage() {
  const { students, loading } = useCoach();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = students.filter((student) => student.studentName.toLowerCase().includes(query));

  return (
    <>
      <PageHeading title="Students" description="Students in the batches you coach." />
      <label htmlFor="student-search" className="sr-only">
        Search students
      </label>
      <div className="mb-4 flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3.5 focus-within:border-accent focus-within:ring-4 focus-within:ring-[#007aff1f]">
        <Icon name="search" size={17} className="text-muted" />
        <input
          id="student-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name"
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
        />
      </div>

      {loading ? (
        <Spinner label="Loading students…" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="people"
          title={students.length ? "No matching students" : "No students yet"}
          detail={
            students.length
              ? "Try a different name."
              : "Students appear here once they’re enrolled in a batch you coach."
          }
        />
      ) : (
        <ul className="space-y-2">
          {visible.map((student) => (
            <li key={student.studentId}>
              <LinkPanel href={`/coach/students/${student.studentId}`} className="flex items-center gap-3">
                <Initial name={student.studentName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{student.studentName}</p>
                  <p className="truncate text-sm text-text-secondary">
                    {student.batches.map((batch) => batch.name).join(" · ")}
                  </p>
                </div>
                <Icon name="chevron-right" size={18} className="text-muted" />
              </LinkPanel>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
