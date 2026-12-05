import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";
import { AuthProvider } from "@/providers/auth-provider";
import { ServiceWorkerRegistration } from "@/features/pwa/service-worker-registration";

export const metadata: Metadata = {
  title: "SportDesk | Academy workspace",
  description: "Academy operations workspace for SportDesk.",
  applicationName: "SportDesk",
  appleWebApp: {
    capable: true,
    title: "SportDesk",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
