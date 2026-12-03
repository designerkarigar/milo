import { apiClient, responseBody, unwrapList } from "../Api/apiClient";

/**
 * Pet types and breeds for form suggestions (public, no token):
 *   GET /lookup/pets                    → [{ petType, breedCount }]
 *   GET /lookup/petBreeds?petType=dog   → ["Beagle", …]
 * Reference data, so results are cached for the session; a failed or empty lookup resolves to [] (inputs stay free text).
 */
let typesPromise = null;
const breedsByType = new Map();

const listOrEmpty = (response) => (responseBody(response)?.status === "ok" ? unwrapList(response) : []);

export const fetchPetTypes = () => {
  if (!typesPromise) {
    typesPromise = apiClient
      .get("/lookup/pets", { skipAuth: true })
      .then((response) => listOrEmpty(response).map((t) => t?.petType).filter(Boolean))
      .catch(() => {
        typesPromise = null; // retry next time
        return [];
      });
  }
  return typesPromise;
};

export const fetchPetBreeds = (petType) => {
  const key = String(petType || "").trim().toLowerCase();
  if (!key) return Promise.resolve([]);
  if (!breedsByType.has(key)) {
    breedsByType.set(
      key,
      apiClient
        .get("/lookup/petBreeds", { params: { petType: key }, skipAuth: true })
        .then((response) => listOrEmpty(response).filter((b) => typeof b === "string" && b))
        .catch(() => {
          breedsByType.delete(key);
          return [];
        })
    );
  }
  return breedsByType.get(key);
};

export const resetPetLookupCache = () => {
  typesPromise = null;
  breedsByType.clear();
};
