import { TRACK_RED } from "./brand-paths";
import { Runners, SymbolMask } from "./logo";

/**
 * App-open intro: picks up from the phone's own launch screen (the red symbol, 120 pt, centred on
 * Ink; see the manifest and public/splash) so there is no jump. The runners do one lap, a ring
 * pulses out, the mark beats once and the screen fades into the app, about 1.3 s in all.
 *
 * It is in every page's HTML but hidden; LAUNCH_INTRO_SCRIPT shows it by setting `data-launch` on
 * <html> before the first paint, only when the installed app is opened. The app keeps loading
 * underneath, so the intro never delays it. Decorative, so hidden from screen readers.
 */
export function LaunchIntro() {
  return (
    <div id="sd-launch" aria-hidden="true">
      <svg viewBox="0 0 256 256" width="120" height="120" className="overflow-visible" focusable="false">
        <SymbolMask id="sd-launch-mask" small={false} />
        <g className="sd-launch-mark">
          <rect width="256" height="256" fill={TRACK_RED} mask="url(#sd-launch-mask)" />
          <Runners small={false} className="sd-launch-run" />
        </g>
        <circle className="sd-launch-ring" cx="129" cy="128" r="112" fill="none" stroke={TRACK_RED} strokeWidth="6" />
      </svg>
    </div>
  );
}
