import { apiClient, apiErrorMessage, assertOk, unwrapFirst } from "../Api/apiClient";

/**
 * Pet fields an owner edits from the profile page. Ids, owner, photos, location and server flags are never
 * sent — the backend rejects primary keys in the body and would otherwise overwrite managed fields.
 * Matching visibility has its own endpoint (matchApi.setMatchingDiscovery).
 */
export const EDITABLE_PET_FIELDS = [
  "name",
  "petType",
  "breed",
  "breedCategory",
  "origin",
  "avgMass",
  "lifespan",
  "description",
  "info",
  "availableForAdoption",
];

export const buildPetUpdatePayload = (values = {}) => {
  const payload = {};
  EDITABLE_PET_FIELDS.forEach((key) => {
    if (!(key in values)) return;
    const value = values[key];
    payload[key] = key === "availableForAdoption" ? Boolean(value) : typeof value === "string" ? value.trim() : value;
  });
  return payload;
};

const petPath = (petId) => {
  const id = String(petId || "").trim();
  if (!id) throw new Error("Missing pet id");
  return `/pets/${encodeURIComponent(id)}`;
};

/** PUT /pets/{uid} with whitelisted fields. Returns the saved record when the API sends one. */
export const updatePetDetails = async (petId, values) => {
  try {
    const response = await apiClient.put(petPath(petId), buildPetUpdatePayload(values));
    assertOk(response, "We couldn't save your pet's details.");
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't save your pet's details."));
  }
};

/** DELETE /pets/{uid} (owner only). */
export const deletePet = async (petId) => {
  try {
    const response = await apiClient.delete(petPath(petId));
    assertOk(response, "We couldn't delete this pet.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't delete this pet."));
  }
};

/** True when the signed-in user owns the pet (compared against the stored Milo userName). */
export const isPetOwner = (pet, myUserName = localStorage.getItem("username")) =>
  Boolean(pet && myUserName && myUserName !== "none" && pet.userName === myUserName);
