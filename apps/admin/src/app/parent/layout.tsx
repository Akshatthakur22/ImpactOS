import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ParentLayout } from "@/features/parent/parent-layout";

export const metadata: Metadata = { title: "Family | Sport Desk" };

export default function Layout({ children }: { children: ReactNode }) {
  return <ParentLayout>{children}</ParentLayout>;
}
