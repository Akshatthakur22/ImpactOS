import { resolve } from "node:path";
import type { NextConfig } from "next";

/**
 * Optional same-origin API proxy. When set (for example `http://localhost:4000`), requests to
 * `/api/v1/*` on this app are forwarded to the API, so `NEXT_PUBLIC_API_URL=/api/v1` works and a
 * single HTTPS address (such as a tunnel to a phone) serves both the app and the API.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET?.trim().replace(/\/$/, "");

/** Extra hostnames allowed to load development assets, such as an HTTPS tunnel (comma-separated). */
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

/**
 * Docker builds set NEXT_OUTPUT_STANDALONE=1 to emit a self-contained server (`.next/standalone`).
 * Tracing starts at the workspace root so the shared contracts package is included.
 */
const standaloneOutput =
  process.env.NEXT_OUTPUT_STANDALONE === "1"
    ? { output: "standalone" as const, outputFileTracingRoot: resolve(process.cwd(), "../..") }
    : {};

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...standaloneOutput,
  transpilePackages: ["@sportdesk/contracts"],
  devIndicators: false,
  ...(allowedDevOrigins.length ? { allowedDevOrigins } : {}),
  async rewrites() {
    if (!apiProxyTarget) return [];
    return [{ source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Geolocation is used for coach check-in only; camera and microphone are not used.
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(), microphone=()",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
