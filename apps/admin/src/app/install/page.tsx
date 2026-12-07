import type { Metadata } from "next";
import InstallPage from "@/features/pwa/install-page";

export const metadata: Metadata = { title: "Install | Sport Desk" };

export default function Page() {
  return <InstallPage />;
}
