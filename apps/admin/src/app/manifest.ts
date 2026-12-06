import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sport Desk",
    short_name: "Sport Desk",
    description: "Academy workspace for coaches, parents, and administrators.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // The Android launch screen: the app icon on Ink, continued by the in-app launch screen.
    background_color: "#101820",
    theme_color: "#FFFFFF",
    categories: ["sports", "education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Coach: today’s classes", short_name: "Classes", url: "/coach" },
      { name: "Parent: today", short_name: "Family", url: "/parent" },
    ],
  };
}
