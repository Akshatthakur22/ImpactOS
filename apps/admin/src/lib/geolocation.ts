import type { CoachCheckInRequest } from "@sportdesk/contracts";

/** The API refuses check-in fixes less precise than this. */
const MAX_ACCURACY_METERS = 50;
/** How long to wait for a precise enough fix before giving up. */
const WAIT_MS = 20_000;

/**
 * Reads a precise position for coach check-in. Phones often report a rough first fix (from Wi-Fi or
 * the mobile network), so this keeps listening until GPS is precise enough instead of failing on the
 * first reading. The browser asks for permission the first time; the position is sent only with the
 * check-in request and never stored locally.
 */
export function getCheckInPosition(): Promise<CoachCheckInRequest> {
  return new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      reject(new Error("Location needs a secure (https) connection. Open Sport Desk over https."));
      return;
    }
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser can’t share your location, so check-in isn’t available."));
      return;
    }
    let best: GeolocationCoordinates | null = null;
    let done = false;
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(watch);
      window.clearTimeout(timer);
      if (error) reject(error);
      else if (best)
        resolve({
          latitude: best.latitude,
          longitude: best.longitude,
          accuracyMeters: best.accuracy,
        });
    };
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!(coords.accuracy > 0)) return;
        if (!best || coords.accuracy < best.accuracy) best = coords;
        if (best.accuracy <= MAX_ACCURACY_METERS) finish();
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          finish(
            new Error(
              "Location access is off for Sport Desk. Allow location in your browser or phone settings so the academy can confirm you’re at the facility.",
            ),
          );
        }
        // Other errors are often temporary while GPS starts; keep listening until the timer ends.
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    );
    const timer = window.setTimeout(
      () =>
        finish(
          new Error(
            best
              ? `Your location is only accurate to about ${Math.round(best.accuracy)} m. Turn on precise location, step outside or near a window, and try again.`
              : "Finding your location took too long. Check that location is on, then try again.",
          ),
        ),
      WAIT_MS,
    );
  });
}
