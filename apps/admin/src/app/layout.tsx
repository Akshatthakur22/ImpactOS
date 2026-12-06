import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@/styles/globals.css";
import { AuthProvider } from "@/providers/auth-provider";
import { ServiceWorkerRegistration } from "@/features/pwa/service-worker-registration";
import { launchImages } from "@/lib/launch-images";
import { LAUNCH_INTRO_SCRIPT } from "@/lib/launch-state";
import { LaunchIntro } from "@/components/brand/launch-intro";

/**
 * DM Sans, the brand typeface (SIL Open Font License, see src/fonts/DM-Sans-OFL.txt). Served from
 * this app with the build, so there is no request to a font service; until it loads, a metric-matched
 * system font is shown so text does not jump.
 */
const dmSans = localFont({
  src: "../fonts/dm-sans-latin-wght.woff2",
  weight: "100 1000",
  style: "normal",
  display: "swap",
  variable: "--font-dm-sans",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: "Sport Desk | Academy workspace",
  description: "Academy operations workspace for coaches, parents, and administrators.",
  applicationName: "Sport Desk",
  appleWebApp: {
    capable: true,
    title: "Sport Desk",
    statusBarStyle: "default",
    startupImage: launchImages,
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
    // suppressHydrationWarning: the intro script may set data-launch on <html> before React loads.
    <html lang="en" className={dmSans.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_INTRO_SCRIPT }} />
        <LaunchIntro />
        <AuthProvider>{children}</AuthProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
