import type { PublicUser } from "@sportdesk/contracts";
import { homePathForRole } from "./role-home";

/**
 * What the app needs to open straight into the right workspace on the next launch: the role's home
 * path and the academy name for the header. Not a session: the API still checks the sign-in on
 * every request, and the workspace redirects to sign-in when the session has ended. Cleared on
 * sign-out.
 */
const KEY = "sportdesk.launch";
const HOMES = ["/dashboard", "/coach", "/parent"];

export type LaunchState = { home: string; academyName: string };

export function rememberLaunch(user: PublicUser) {
  try {
    const state: LaunchState = { home: homePathForRole(user.role), academyName: user.academyName };
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private browsing); the app just opens the slower way.
  }
}

export function forgetLaunch() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

export function readLaunch(): LaunchState | null {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (!value || typeof value !== "object") return null;
    const { home, academyName } = value as Record<string, unknown>;
    if (typeof home !== "string" || !HOMES.includes(home)) return null;
    return { home, academyName: typeof academyName === "string" ? academyName.slice(0, 120) : "" };
  } catch {
    return null;
  }
}

/**
 * Runs in the start page's HTML before any JavaScript bundle loads: a returning user goes straight
 * to their workspace (served from the device by the service worker) instead of waiting on "/".
 */
export const LAUNCH_REDIRECT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)})||"null");if(s&&${JSON.stringify(HOMES)}.indexOf(s.home)>-1)location.replace(s.home)}catch(e){}`;
