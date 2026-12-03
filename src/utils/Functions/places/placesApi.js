import { apiClient, responseBody, unwrapList } from "../Api/apiClient";

/** Backend enums (db-constants PLACE_TYPE_LABELS / PET_POLICY / PET_AMENITY_LABELS) with display labels. */
export const PLACE_TYPE_LABELS = {
  STORE: "Pet store",
  RESTAURANT: "Restaurant",
  CAFE: "Café",
  HOTEL: "Hotel",
  MALL: "Mall",
  THEATER: "Theatre",
  PARK: "Park",
  BEACH: "Beach",
  EVENT: "Event",
  GYM: "Gym",
  SALON: "Salon",
  OTHER: "Other",
};

export const PET_POLICY_LABELS = {
  WELCOME: "All pets welcome",
  LEASHED_ONLY: "Leashed pets only",
  SMALL_PETS_ONLY: "Small pets only",
  OUTDOOR_ONLY: "Outdoor areas only",
  DESIGNATED_AREA: "Designated pet area",
  SERVICE_ANIMALS_ONLY: "Service animals only",
};

export const PET_AMENITY_LABELS = {
  WATER_BOWLS: "Water bowls",
  PET_MENU: "Pet menu",
  PLAY_AREA: "Play area",
  WASTE_STATIONS: "Waste stations",
  PET_SEATING: "Pet seating",
  PET_PARKING: "Pet parking",
  GROOMING: "Grooming",
};

export const labelOf = (map, key) => map[String(key || "").toUpperCase()] || key || "";

const blank = (v) => v === undefined || v === null || String(v).trim() === "";

/**
 * Public directory (PUBLISHED + PENDING_REVIEW venues of every user). Requires sign-in on the dev gateway.
 * Filters: placeType, petPolicy, petFriendly, city, state; near-me with lat/long/radius (metres).
 */
export const fetchPlaces = async (filters = {}) => {
  const params = { pageNo: filters.pageNo ?? 0, pageSize: filters.pageSize ?? 24 };
  ["placeType", "petPolicy", "city", "state"].forEach((key) => {
    if (!blank(filters[key])) params[key] = String(filters[key]).trim();
  });
  if (filters.petFriendly === true) params.petFriendly = true;
  if (!blank(filters.lat) && !blank(filters.long)) {
    params.lat = filters.lat;
    params.long = filters.long;
    if (!blank(filters.radius)) params.radius = filters.radius;
  }
  return unwrapList(await apiClient.get("/places", { params }));
};

export const fetchPlaceById = async (uid) => {
  const list = unwrapList(await apiClient.get(`/places/${encodeURIComponent(uid)}`));
  return list[0] || null;
};

/**
 * Full-text search (≥ 2 chars). Hits come from the search index, which lags new venues until the backend sync
 * job runs — callers merge with the directory page. Hits are tagged `_fromSearch`.
 */
export const searchPlaces = async ({ query, placeType, petPolicy, lat, long, limit = 50 } = {}) => {
  const text = String(query || "").trim();
  if (text.length < 2) return [];
  const params = { query: text, limit };
  if (!blank(placeType)) params.placeType = placeType;
  if (!blank(petPolicy)) params.petPolicy = petPolicy;
  if (!blank(lat) && !blank(long)) {
    params.lat = lat;
    params.long = long;
  }
  const body = responseBody(await apiClient.get("/userOperations/searchPlaces", { params })) || {};
  const hits = Array.isArray(body.results) ? body.results : Array.isArray(body.record) ? body.record : [];
  return hits.filter((h) => h && h.uid).map((h) => ({ ...h, location: h.location || { city: h.city, state: h.state }, _fromSearch: true }));
};

/** Directory rows first, then search hits not already shown. */
export const mergePlaces = (rows = [], hits = []) => {
  const seen = new Set();
  return [...rows, ...hits].filter((p) => {
    if (!p?.uid || seen.has(p.uid)) return false;
    seen.add(p.uid);
    return true;
  });
};

/** Client-side text match for directory rows (search hits already matched). */
export const matchesPlaceText = (place, text) => {
  if (place?._fromSearch) return true;
  const needle = String(text || "").trim().toLowerCase();
  if (!needle) return true;
  return [place?.name, place?.description, place?.category, labelOf(PLACE_TYPE_LABELS, place?.placeType), place?.location?.city, place?.location?.state, place?.location?.address]
    .some((v) => String(v || "").toLowerCase().includes(needle));
};

/** "Mon–Fri 9–6" style text from openingHours (string, array of strings, or {day: hours} object). */
export const formatOpeningHours = (hours) => {
  if (!hours) return "";
  if (typeof hours === "string") return hours;
  if (Array.isArray(hours)) return hours.filter(Boolean).join(", ");
  if (typeof hours === "object") return Object.entries(hours).map(([day, value]) => `${day}: ${value}`).join(", ");
  return "";
};

export const placePhoto = (place) => {
  if (place?.profilePhoto && typeof place.profilePhoto === "string") return place.profilePhoto;
  if (place?.profilePhoto?.url) return place.profilePhoto.url;
  const photo = Array.isArray(place?.photos) ? place.photos.find((p) => p && (p.url || typeof p === "string")) : null;
  return typeof photo === "string" ? photo : photo?.url || "";
};
