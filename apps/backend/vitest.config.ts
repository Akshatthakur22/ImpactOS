import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    testTimeout: 10_000,
    // Each file replays every migration into an in-memory PGlite database before its tests.
    hookTimeout: 30_000,
  },
});
