import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CoachLayout } from "@/features/coach/coach-layout";

export const metadata: Metadata = { title: "Coach | Sport Desk" };

export default function Layout({ children }: { children: ReactNode }) {
  return <CoachLayout>{children}</CoachLayout>;
}
