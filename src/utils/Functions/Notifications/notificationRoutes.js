/**
 * Maps a notification's deep-link (`initialPageName` + `parameterData`, the same keys in inbox items
 * and in FCM push data) to a web route. Page keys come from the backend template registry
 * (milo-commons/commons/notification-templates.js). Pages the web doesn't have yet (chat, reviews)
 * return null and the user stays on the inbox.
 */

/** `parameterData` arrives as a JSON string (push data, inbox) or already parsed. */
export const parseParameterData = (raw) => {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const seg = (value) => encodeURIComponent(String(value));

const ROUTES = {
  matchRequest: () => ({ path: "/match-making/requests" }),
  matches: () => ({ path: "/match-making/requests?tab=matches" }),
  petProfile: (p) => (p.petId ? { path: `/pet/${seg(p.petId)}`, state: { readOnly: true, source: "notification" } } : null),
  lostPetDetails: (p) => {
    if (!p.reportUid) return { path: "/lost-found" };
    if (p.sightingId) return { path: `/lost-found/${seg(p.reportUid)}/sightings/${seg(p.sightingId)}` };
    return { path: `/lost-found/${seg(p.reportUid)}` };
  },
  lostAndFound: () => ({ path: "/lost-found" }),
  lostAndFoundClaims: () => ({ path: "/lost-found/match-requests" }),
  // Providers get "new booking" / updates on bookings they received; customers on their own bookings.
  bookingDetails: (p) => ({ path: /^provider$/i.test(String(p.recipientRole || "")) ? "/provider-bookings" : "/my-bookings" }),
  // The owner gets "new request" (status PENDING; NGO flow sends recipientRole "provider"), the adopter gets updates.
  adoptionRequestDetails: (p) => ({
    path: /^(owner|provider)$/i.test(String(p.recipientRole || "")) || String(p.status || "").toUpperCase() === "PENDING" ? "/adoption-requests?tab=received" : "/adoption-requests",
  }),
  // Pet registration + insurance (pet-services events): the pet's journey page, opened at the relevant step.
  petRegistrationDetails: (p) => petJourneyTarget(p.petId, "certificate"),
  insuranceApplicationDetails: (p) => petJourneyTarget(p.petId, "insurance"),
  insurancePolicyDetails: (p) => petJourneyTarget(p.petId, "policy"),
  home: () => ({ path: "/home" }),
};

function petJourneyTarget(petId, step) {
  return { path: petId ? `/pet-insurance/${seg(petId)}?step=${step}` : "/pet-insurance" };
}

/**
 * @param {{ initialPageName?: string, parameterData?: string|object }} notification
 * @returns {{ path: string, state?: object } | null}
 */
export const notificationTarget = (notification) => {
  const build = ROUTES[notification?.initialPageName];
  return build ? build(parseParameterData(notification.parameterData)) : null;
};
