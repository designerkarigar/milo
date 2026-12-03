const MESSAGES = {
  1: "Location access was denied. Allow it in your browser settings, or type the address instead.",
  2: "Your location isn't available right now.",
  3: "Getting your location took too long. Please try again.",
};

/**
 * Asks the browser for the current position, only when called (e.g. a "Use my current location" click).
 * @returns {Promise<{ lat: number, long: number }>} rejects with a user-readable Error.
 */
export const getCurrentCoordinates = () =>
  new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Your browser doesn't support location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, long: position.coords.longitude }),
      (error) => reject(new Error(MESSAGES[error?.code] || "We couldn't get your location.")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  });
