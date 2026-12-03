import { apiClient, responseBody, unwrapList } from "../Api/apiClient";

/** Listing types returned by searchProviders, in display order. `table` = the by-id GET path. */
export const SEARCH_TYPES = [
  { entityType: "vets", label: "Vets", table: "vets" },
  { entityType: "creches", label: "Day care", table: "creches" },
  { entityType: "services", label: "Pet services", table: "services" },
  { entityType: "ngo", label: "NGOs", table: "ngo" },
  { entityType: "activists", label: "Activists", table: "activists" },
  { entityType: "market", label: "Shops", table: "market" },
  { entityType: "pets", label: "Pets", table: "pets" },
];

export const PET_ENTITY_TYPE = "pets";

export const MIN_QUERY_LENGTH = 2;

/**
 * Full-text provider search (GET /userOperations/searchProviders; signed-in — the dev gateway answers 401 without a
 * token). Exact-word matching on name/tags/city (not typo-tolerant). Optional `entityTypes` narrows the search.
 */
export const searchProviders = async (query, entityTypes = []) => {
  const text = String(query || "").trim();
  if (text.length < MIN_QUERY_LENGTH) return [];
  const params = { query: text, limit: 50 };
  if (entityTypes.length) params.entityTypes = entityTypes.join(",");
  const body = responseBody(await apiClient.get("/userOperations/searchProviders", { params })) || {};
  return (Array.isArray(body.results) ? body.results : []).filter((r) => r && r.uid && r.entityType);
};

/**
 * Full-text pet search (GET /userOperations/searchPets; signed-in). Same index as providers; ranked with a boost for
 * pets near the searcher. Hits carry name, tags (type/breed…), city and photos.
 */
export const searchPets = async (query) => {
  const text = String(query || "").trim();
  if (text.length < MIN_QUERY_LENGTH) return [];
  const body = responseBody(await apiClient.get("/userOperations/searchPets", { params: { query: text, limit: 50 } })) || {};
  return (Array.isArray(body.results) ? body.results : []).filter((r) => r && r.uid).map((r) => ({ ...r, entityType: PET_ENTITY_TYPE }));
};

/**
 * Search for the Search page: `type` "" = providers and pets together (a failing pet search doesn't hide providers),
 * "pets" = pets only, anything else = providers of that type.
 */
export const searchAll = async (query, type = "") => {
  if (type === PET_ENTITY_TYPE) return searchPets(query);
  if (type) return searchProviders(query, [type]);
  const [providers, pets] = await Promise.all([searchProviders(query), searchPets(query).catch(() => [])]);
  return [...providers, ...pets];
};

/** Results grouped by type in SEARCH_TYPES order (unknown types go last). */
export const groupResults = (results) => {
  const order = SEARCH_TYPES.map((t) => t.entityType);
  const groups = new Map();
  results.forEach((r) => {
    if (!groups.has(r.entityType)) groups.set(r.entityType, []);
    groups.get(r.entityType).push(r);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)))
    .map(([entityType, items]) => ({ entityType, label: SEARCH_TYPES.find((t) => t.entityType === entityType)?.label || entityType, items }));
};

/** The full listing record for a hit (by-id GET), so the existing detail modals can render it. */
export const fetchListingForHit = async (hit) => {
  const table = SEARCH_TYPES.find((t) => t.entityType === hit.entityType)?.table || hit.entityType;
  const list = unwrapList(await apiClient.get(`/${encodeURIComponent(table)}/${encodeURIComponent(hit.uid)}`));
  return list[0] || null;
};
