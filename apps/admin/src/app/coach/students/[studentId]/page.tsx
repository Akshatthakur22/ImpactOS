"use client";

import { use } from "react";
import CoachStudentPage from "@/features/coach/student-page";

export default function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);
  return <CoachStudentPage key={studentId} studentId={studentId} />;
}
