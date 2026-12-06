import type { CoachCheckInRequest } from "@sportdesk/contracts";

/** The API rejects check-in fixes less precise than this. */
const MAX_ACCURACY_METERS = 100;

/**
 * Reads a fresh, high-accuracy position for coach check-in. The browser asks for permission the
 * first time; the position is sent only with the check-in request and never stored locally.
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
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (!(accuracy > 0) || accuracy > MAX_ACCURACY_METERS) {
          reject(
            new Error(
              `Your location is only accurate to about ${Math.round(accuracy)} m. Move to an open area, turn on precise location, and try again.`,
            ),
          );
          return;
        }
        resolve({ latitude, longitude, accuracyMeters: accuracy });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location access is off for Sport Desk. Allow location in your browser or phone settings so the academy can confirm you’re at the branch.",
            ),
          );
        } else if (error.code === error.TIMEOUT) {
          reject(new Error("Finding your location took too long. Try again in an open area."));
        } else {
          reject(new Error("Your location isn’t available right now. Try again in a moment."));
        }
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}
