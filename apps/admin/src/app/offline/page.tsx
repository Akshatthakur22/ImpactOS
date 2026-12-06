import type { Metadata } from "next";
import { OfflineRetryButton } from "@/features/pwa/offline-retry-button";
import { BrandMark } from "@/features/portal/portal-splash";

export const metadata: Metadata = { title: "Offline | Sport Desk" };

/** Served by the service worker when a page is requested without a connection. */
export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-secondary px-6">
      <section className="w-full max-w-sm rounded-[20px] border border-line bg-white p-7 text-center">
        <div className="flex justify-center">
          <BrandMark />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight">You’re offline</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          This page hasn’t been saved on this device yet. Reconnect to the internet and try again.
          Attendance you already saved offline is kept on this device and syncs when you’re back
          online.
        </p>
        <OfflineRetryButton />
      </section>
    </main>
  );
}
