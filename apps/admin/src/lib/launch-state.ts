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

const OPENED_KEY = "sportdesk.opened";

/**
 * The app-open intro (see components/brand/launch-intro.tsx). Runs at the top of every page,
 * before anything paints, and shows the intro only when the installed app is opened: not in a
 * browser tab, not when someone turns on "reduce motion", and once per launch (sessionStorage
 * starts empty each time the app is opened, and survives reloads). On "/" for a returning user it
 * waits, because that page is about to move to their workspace, where the intro then plays.
 * Removed again after it finishes, without waiting for the app's JavaScript.
 */
export const LAUNCH_INTRO_SCRIPT = `try{var d=document.documentElement,m=window.matchMedia;if(((m&&m("(display-mode: standalone)").matches)||navigator.standalone===true)&&!(m&&m("(prefers-reduced-motion: reduce)").matches)&&!sessionStorage.getItem(${JSON.stringify(OPENED_KEY)})){var s=null;try{s=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)})||"null")}catch(e){}if(!(location.pathname==="/"&&s&&${JSON.stringify(HOMES)}.indexOf(s.home)>-1)){sessionStorage.setItem(${JSON.stringify(OPENED_KEY)},"1");d.setAttribute("data-launch","");setTimeout(function(){d.removeAttribute("data-launch")},1500)}}}catch(e){}`;
