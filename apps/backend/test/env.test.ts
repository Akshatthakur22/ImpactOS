import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";

describe("environment configuration", () => {
  it("rejects missing database URLs and weak access secrets without displaying their values", () => {
    expect(() => loadEnv({} as NodeJS.ProcessEnv)).toThrow("Invalid environment configuration");
    expect(() =>
      loadEnv({
        DATABASE_URL: "postgresql://localhost/sportdesk",
        JWT_ACCESS_SECRET: "short",
      } as NodeJS.ProcessEnv),
    ).toThrow("JWT_ACCESS_SECRET: String must contain at least 32 character(s)");
  });

  it("loads explicit local settings", () => {
    const parsed = loadEnv({
      NODE_ENV: "test",
      PORT: "4550",
      DATABASE_URL: "postgresql://localhost/sportdesk",
      JWT_ACCESS_SECRET: "a-test-secret-with-more-than-thirty-two-characters",
      WEB_ORIGIN: "http://localhost:3000",
    } as NodeJS.ProcessEnv);
    expect(parsed.PORT).toBe(4550);
    expect(parsed.TRUST_PROXY_HOPS).toBe(0);
    expect(parsed.SESSION_TTL_DAYS).toBe(30);
  });

  it("treats blank optional email and admissions settings as unset", () => {
    const parsed = loadEnv({
      DATABASE_URL: "postgresql://localhost/sportdesk",
      JWT_ACCESS_SECRET: "a-test-secret-with-more-than-thirty-two-characters",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      PUBLIC_ADMISSIONS_ACADEMY_ID: "",
      PUBLIC_ADMISSIONS_WEB_ORIGIN: "",
    } as NodeJS.ProcessEnv);
    expect(parsed.RESEND_API_KEY).toBeUndefined();
    expect(parsed.EMAIL_FROM).toBeUndefined();
    expect(parsed.PUBLIC_ADMISSIONS_ACADEMY_ID).toBeUndefined();
    expect(parsed.PUBLIC_ADMISSIONS_WEB_ORIGIN).toBeUndefined();
  });

  it("turns web push on only when all three VAPID settings are present", () => {
    const base = {
      DATABASE_URL: "postgresql://localhost/sportdesk",
      JWT_ACCESS_SECRET: "a-test-secret-with-more-than-thirty-two-characters",
    };
    const blank = loadEnv({
      ...base,
      WEB_PUSH_VAPID_PUBLIC_KEY: "",
      WEB_PUSH_VAPID_PRIVATE_KEY: "",
      WEB_PUSH_SUBJECT: "",
    } as NodeJS.ProcessEnv);
    expect(blank.WEB_PUSH_VAPID_PUBLIC_KEY).toBeUndefined();
    expect(blank.COACH_REMINDER_INTERVAL_MINUTES).toBe(5);

    expect(() =>
      loadEnv({ ...base, WEB_PUSH_SUBJECT: "mailto:ops@example.test" } as NodeJS.ProcessEnv),
    ).toThrow(
      "Set WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY, and WEB_PUSH_SUBJECT together.",
    );

    const configured = loadEnv({
      ...base,
      WEB_PUSH_VAPID_PUBLIC_KEY: "B".repeat(87),
      WEB_PUSH_VAPID_PRIVATE_KEY: "p".repeat(43),
      WEB_PUSH_SUBJECT: "https://academy.example.test",
    } as NodeJS.ProcessEnv);
    expect(configured.WEB_PUSH_SUBJECT).toBe("https://academy.example.test");
  });
});
