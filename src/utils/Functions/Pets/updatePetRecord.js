import { apiClient } from "../Api/apiClient";

/**
 * PUT /pets/:id — body uses storage field names (e.g. availableForAdoption).
 * Returns the raw axios response (callers read `data.response.record`).
 */
export async function updatePetRecord(petId, payload) {
  return apiClient.put(`/pets/${encodeURIComponent(petId)}`, payload);
}
