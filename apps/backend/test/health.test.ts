import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { SportDeskAuthService } from "../src/modules/auth/auth.service.js";

const dummyAuth = {} as SportDeskAuthService;

describe("health checks", () => {
  it("returns 200 ok when database connectivity check succeeds", async () => {
    const app = createApp({
      auth: dummyAuth,
      webOrigin: "http://localhost:3000",
      secureCookies: false,
      sessionTtlDays: 30,
      dbCheck: async () => {
        return true;
      },
    });

    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "sportdesk-api",
      version: "0.1.0",
    });

    const readyResponse = await request(app).get("/health/ready");
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.body).toEqual({
      status: "ok",
      service: "sportdesk-api",
      version: "0.1.0",
    });
  });

  it("returns 503 unavailable when database connectivity check fails without leaking errors", async () => {
    const app = createApp({
      auth: dummyAuth,
      webOrigin: "http://localhost:3000",
      secureCookies: false,
      sessionTtlDays: 30,
      dbCheck: async () => {
        throw new Error("FATAL: connection to server at postgresql://postgres:secret@db:5432 failed");
      },
    });

    const response = await request(app).get("/health");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "unavailable",
      service: "sportdesk-api",
    });
    // Ensure no secret or internal error details leaked
    expect(JSON.stringify(response.body)).not.toContain("postgres");
    expect(JSON.stringify(response.body)).not.toContain("secret");

    const readyResponse = await request(app).get("/health/ready");
    expect(readyResponse.status).toBe(503);
    expect(readyResponse.body).toEqual({
      status: "unavailable",
      service: "sportdesk-api",
    });
  });

  it("returns 503 unavailable when database check times out", async () => {
    const app = createApp({
      auth: dummyAuth,
      webOrigin: "http://localhost:3000",
      secureCookies: false,
      sessionTtlDays: 30,
      dbCheckTimeoutMs: 100, // Short timeout for test
      dbCheck: async () => {
        await new Promise((resolve) => setTimeout(resolve, 500)); // Hangs longer than timeout
      },
    });

    const response = await request(app).get("/health");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "unavailable",
      service: "sportdesk-api",
    });
  });

  it("returns 200 on /health/live regardless of database failure", async () => {
    const app = createApp({
      auth: dummyAuth,
      webOrigin: "http://localhost:3000",
      secureCookies: false,
      sessionTtlDays: 30,
      dbCheck: async () => {
        throw new Error("DB offline");
      },
    });

    const liveResponse = await request(app).get("/health/live");
    expect(liveResponse.status).toBe(200);
    expect(liveResponse.body).toEqual({
      status: "ok",
      service: "sportdesk-api",
    });
  });
});
