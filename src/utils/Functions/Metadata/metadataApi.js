import { apiClient, apiErrorMessage, assertOk, unwrapList } from "../Api/apiClient";

/**
 * Per-user metadata on a listing (vets, creches, ngo, services, places…): reviews (with a 1–5 rating) and
 * favourites. Each user has at most one of each per listing; the backend keys them by
 * (serviceType, serviceUID, userName) and PUT/DELETE act on the caller's own record.
 *
 * Read scoping (verified on dev): the default GET returns only the caller's own records for the listing,
 * `useQueryFilter=true` returns everyone else's — the full list needs both.
 */

const path = (kind, serviceType, serviceUID) => {
  if (!serviceType || !serviceUID) throw new Error("Missing listing reference");
  return `/${kind}/${encodeURIComponent(serviceType)}/${encodeURIComponent(serviceUID)}`;
};

const write = async (request, fallbackMessage) => {
  try {
    const response = await request();
    assertOk(response, fallbackMessage);
    return response;
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

const recordTime = (r) => Number(r?.upddt || r?.crdt || r?.time || 0);

/** The caller's own record(s) of `kind` on a listing ([] when none). */
export const fetchMyMetadata = async (kind, serviceType, serviceUID) =>
  unwrapList(await apiClient.get(path(kind, serviceType, serviceUID), { params: { pageSize: 50 } }));

/** All reviews on a listing (mine + everyone else's), one per user (latest wins), newest first. */
export const fetchListingReviews = async (serviceType, serviceUID) => {
  const [others, mine] = await Promise.all([
    apiClient.get(path("reviews", serviceType, serviceUID), { params: { useQueryFilter: true, pageSize: 100 } }),
    apiClient.get(path("reviews", serviceType, serviceUID), { params: { pageSize: 50 } }).catch(() => null),
  ]);
  const byUser = new Map();
  [...unwrapList(others), ...(mine ? unwrapList(mine) : [])].forEach((review) => {
    const key = review?.userName;
    if (!key) return;
    const existing = byUser.get(key);
    if (!existing || recordTime(review) > recordTime(existing)) byUser.set(key, review);
  });
  return [...byUser.values()].sort((a, b) => recordTime(b) - recordTime(a));
};

/** Average of the 1–5 ratings present (reviews without a valid rating are ignored). */
export const summarizeRatings = (reviews = []) => {
  const ratings = reviews.map((r) => Number(r?.rating)).filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (!ratings.length) return { average: 0, count: 0 };
  return { average: Math.round((ratings.reduce((s, n) => s + n, 0) / ratings.length) * 10) / 10, count: ratings.length };
};

/** Create or update my review. `exists` = I already have one (PUT), otherwise POST. */
export const saveMyReview = (serviceType, serviceUID, { rating, review }, { exists } = {}) => {
  const stars = Math.round(Number(rating));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) return Promise.reject(new Error("Choose a rating from 1 to 5 stars."));
  const body = { rating: stars, review: String(review || "").trim() };
  return write(
    () => (exists ? apiClient.put(path("reviews", serviceType, serviceUID), body) : apiClient.post(path("reviews", serviceType, serviceUID), body)),
    "We couldn't save your review."
  );
};

const MAX_DUPLICATE_DELETES = 10;

/**
 * Deletes my record of `kind` on a listing. Records created before the backend duplicate fix may exist
 * several times, and DELETE removes one per call — repeat until none is left.
 * @returns {number} how many records were removed
 */
export const deleteMyMetadata = async (kind, serviceType, serviceUID) => {
  let removed = 0;
  for (let i = 0; i < MAX_DUPLICATE_DELETES; i += 1) {
    if (!(await fetchMyMetadata(kind, serviceType, serviceUID)).length) break;
    await write(() => apiClient.delete(path(kind, serviceType, serviceUID)), "We couldn't remove this.");
    removed += 1;
  }
  return removed;
};

export const isMyFavourite = async (serviceType, serviceUID) => (await fetchMyMetadata("favourites", serviceType, serviceUID)).length > 0;

/** Adds a favourite; "already exists" counts as success. */
export const addFavourite = async (serviceType, serviceUID) => {
  try {
    const response = await apiClient.post(path("favourites", serviceType, serviceUID), {});
    const body = response?.data?.response ?? response?.data;
    if (body?.status === "error" && !body?.recordAlreadyExists) throw new Error(body.message || "We couldn't save this favourite.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't save this favourite."));
  }
};

export const removeFavourite = (serviceType, serviceUID) => deleteMyMetadata("favourites", serviceType, serviceUID);

/** Listing types a user can favourite on web, with their page. */
export const FAVOURITE_TYPES = [
  { serviceType: "vets", label: "Vet", page: "/vets" },
  { serviceType: "creches", label: "Day care", page: "/daycare" },
  { serviceType: "ngo", label: "NGO", page: null },
  { serviceType: "services", label: "Service", page: null },
  { serviceType: "places", label: "Place", page: null },
];

/** My favourites across types: GET /favourites/{type} returns the caller's own; deduped by listing. */
export const fetchMyFavourites = async (types = FAVOURITE_TYPES.map((t) => t.serviceType)) => {
  const lists = await Promise.all(
    types.map((type) =>
      apiClient
        .get(`/favourites/${encodeURIComponent(type)}`, { params: { pageSize: 100 } })
        .then(unwrapList)
        .catch(() => [])
    )
  );
  const seen = new Map();
  lists.flat().forEach((fav) => {
    if (!fav?.serviceType || !fav?.serviceUID) return;
    const key = `${fav.serviceType}:${fav.serviceUID}`;
    if (!seen.has(key) || recordTime(fav) > recordTime(seen.get(key))) seen.set(key, fav);
  });
  return [...seen.values()].sort((a, b) => recordTime(b) - recordTime(a));
};

/** A listing's details for the favourites page (authenticated by-id read); null when gone. */
export const fetchListing = async (serviceType, serviceUID) => {
  try {
    const list = unwrapList(await apiClient.get(`/${encodeURIComponent(serviceType)}/${encodeURIComponent(serviceUID)}`));
    return list[0] || null;
  } catch {
    return null;
  }
};
