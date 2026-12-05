"use client";

import { use } from "react";
import CoachSessionPage from "@/features/coach/session-page";

export default function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params);
  return <CoachSessionPage key={sessionId} sessionId={sessionId} />;
}
