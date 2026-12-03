import { apiClient, apiErrorMessage, assertOk, isMissingGatewayRoute, unwrapList } from "../Api/apiClient";

export const ADOPTION_STATUS = { PENDING: "PENDING", ACCEPTED: "ACCEPTED", REJECTED: "REJECTED", WITHDRAWN: "WITHDRAWN" };

/** Thrown when the API Gateway has no /manageAdoption route (dev, 2026-11-30: 403 "Missing Authentication Token"). */
export class AdoptionUnavailableError extends Error {
  constructor() {
    super("Adoption requests aren't available yet.");
    this.name = "AdoptionUnavailableError";
  }
}

const run = async (request, fallbackMessage) => {
  try {
    const response = await request();
    assertOk(response, fallbackMessage);
    return response;
  } catch (err) {
    if (isMissingGatewayRoute(err)) throw new AdoptionUnavailableError();
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

/** Other users' pets listed for adoption (generic GET with useQueryFilter excludes the caller's own pets). */
export const fetchAdoptablePets = async () => {
  const response = await apiClient.get("/pets", { params: { useQueryFilter: true, availableForAdoption: true, pageSize: 200 } });
  return unwrapList(response).filter((pet) => pet?.uid && pet.availableForAdoption === true);
};

export const requestAdoption = (petId, message) => {
  const body = { petId };
  const text = String(message || "").trim();
  if (text) body.message = text;
  return run(() => apiClient.post("/manageAdoption/create", body), "We couldn't send your adoption request.");
};

/** role "requested" = requests I made; "received" = requests on my pets. */
export const listAdoptionRequests = async (role = "requested") => {
  const response = await run(() => apiClient.get("/manageAdoption/list", { params: { role } }), "We couldn't load adoption requests.");
  return unwrapList(response).sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
};

/** Owner: ACCEPTED / REJECTED. Adopter: WITHDRAWN. */
export const updateAdoptionStatus = (uid, status) =>
  run(() => apiClient.put("/manageAdoption/updateStatus", null, { params: { uid, status } }), "We couldn't update this request.");

/** A pet by id for request cards (by-id reads aren't scoped to the caller); null when gone. */
export const fetchPetSummary = async (petId) => {
  try {
    return unwrapList(await apiClient.get(`/pets/${encodeURIComponent(petId)}`))[0] || null;
  } catch {
    return null;
  }
};
