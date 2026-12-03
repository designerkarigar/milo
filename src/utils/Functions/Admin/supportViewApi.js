import { apiClient, responseBody, unwrapFirst, unwrapList } from "../Api/apiClient";

/**
 * Admin "support view": read a user's own data exactly as the app shows it to them, using the backend sandbox mode
 * (headers `enable-sandbox-mode: true` + `sandbox-username`; honoured only for admin tokens, every request is written to
 * the activity log with the admin as orgUser). Headers are added PER REQUEST here — never globally — and only GETs
 * (plus the inbox read) are issued, so support view can't change anything.
 */
const sandboxHeaders = (userName) => ({ "enable-sandbox-mode": "true", "sandbox-username": userName });

const sandboxGet = async (userName, path, params = {}) => {
  const response = await apiClient.get(path, { params: { pageSize: 100, ...params }, headers: sandboxHeaders(userName) });
  const body = responseBody(response);
  if (body?.status === "error" && !/no record/i.test(String(body.message || ""))) throw new Error(body.message || "Request failed.");
  return response;
};

const safe = async (fn) => {
  try {
    return { rows: await fn() };
  } catch (err) {
    return { rows: [], error: err.message || "Couldn't load." };
  }
};

const LISTING_TYPES = [
  ["vets", "Vet clinic", (r) => r.clinicName || r.name],
  ["creches", "Day care", (r) => r.crecheName],
  ["ngo", "NGO", (r) => r.organizationName],
  ["services", "Pet service", (r) => r.businessName || r.ownerName],
  ["market", "Pet shop", (r) => r.name],
];

/**
 * Sections of the support view, each { rows, error? }. The profile is loaded first and must be the requested user —
 * otherwise (unknown userName) nothing else is loaded and `{ notFound: true }` is returned.
 */
export const loadSupportView = async (userName) => {
  const profile = await safe(async () => [unwrapFirst(await sandboxGet(userName, "/loggedInUser"))].filter(Boolean));
  if (profile.rows[0]?.userName !== userName) return { notFound: true, profile };
  const [pets, bookings, lostFound, listings, inbox] = await Promise.all([
    safe(async () => unwrapList(await sandboxGet(userName, "/pets", { useQueryFilter: false }))),
    safe(async () => unwrapList(await sandboxGet(userName, "/bookings"))),
    safe(async () => unwrapList(await sandboxGet(userName, "/lostAndFound", { useQueryFilter: false }))),
    safe(async () => {
      const lists = await Promise.all(
        LISTING_TYPES.map(([type, label, name]) =>
          sandboxGet(userName, `/${type}`)
            .then((r) => unwrapList(r).filter((x) => x?.uid && !x.removed).map((x) => ({ type: label, name: name(x) || "—", verified: x.verified === true, uid: x.uid })))
            .catch(() => [])
        )
      );
      return lists.flat();
    }),
    safe(async () => {
      const response = await apiClient.post("/notifications/inbox", { pageSize: 20 }, { headers: sandboxHeaders(userName) });
      const body = responseBody(response);
      if (body?.status === "error") throw new Error(body.message || "Inbox unavailable.");
      return Array.isArray(body?.record) ? body.record : [];
    }),
  ]);
  // Bookings scope = made by them OR received on their listings; split for clarity.
  const made = bookings.rows.filter((b) => b.userName === userName);
  const received = bookings.rows.filter((b) => b.userName !== userName);
  return { profile, pets, bookingsMade: { ...bookings, rows: made }, bookingsReceived: { ...bookings, rows: received }, lostFound, listings, inbox };
};
