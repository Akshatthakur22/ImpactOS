"use client";

import { useCallback, useEffect, useRef } from "react";
import { ApiErrorSchema } from "@sportdesk/contracts";
import { useAuth } from "@/hooks/use-auth";
import { API_BASE, ApiRequestError } from "@/lib/auth-api";

/** The request never reached the API (offline, DNS failure, timeout). Safe to retry later. */
export class NetworkError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "NetworkError";
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

async function readErrorMessage(response: Response) {
  try {
    const parsed = ApiErrorSchema.safeParse(await response.json());
    if (parsed.success) return parsed.data.error.message;
  } catch {
    // Fall back to the generic message below when the body is not an API error.
  }
  return "Something went wrong on the academy server. Try again in a moment.";
}

async function send(path: string, accessToken: string, init: RequestInit) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...init.headers,
      },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (caught) {
    if (controller.signal.aborted) {
      throw new NetworkError("The academy server took too long to respond. Try again.", {
        cause: caught,
      });
    }
    throw new NetworkError("You appear to be offline. Check your connection and try again.", {
      cause: caught,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export type PortalRequest = <T>(
  path: string,
  schema: { parse: (value: unknown) => T },
  init?: RequestInit,
) => Promise<T>;

/**
 * Authenticated JSON requests for the coach and parent portals. The returned function is stable
 * across token refreshes, so it is safe to use as an effect dependency.
 */
export function usePortalRequest(): PortalRequest {
  const { accessToken, refreshSession } = useAuth();
  const tokenRef = useRef(accessToken);
  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  return useCallback(
    async <T,>(path: string, schema: { parse: (value: unknown) => T }, init: RequestInit = {}) => {
      let token = tokenRef.current ?? (await refreshSession());
      if (!token) throw new ApiRequestError("Your session has ended. Sign in again.", 401);
      let response = await send(path, token, init);
      if (response.status === 401) {
        token = await refreshSession();
        if (!token) throw new ApiRequestError("Your session has ended. Sign in again.", 401);
        tokenRef.current = token;
        response = await send(path, token, init);
      }
      if (!response.ok) {
        throw new ApiRequestError(await readErrorMessage(response), response.status);
      }
      const body = (await response.json()) as unknown;
      if (typeof body !== "object" || body === null || !("data" in body)) {
        throw new Error("The academy server returned an unexpected response.");
      }
      try {
        return schema.parse(body.data);
      } catch (error) {
        throw new Error("The academy server returned an unexpected response.", { cause: error });
      }
    },
    [refreshSession],
  );
}

/** A schema for endpoints whose response body the portal does not need. */
export const ignoreResponse = { parse: (_value: unknown) => undefined };

export function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error && caught.message ? caught.message : fallback;
}
