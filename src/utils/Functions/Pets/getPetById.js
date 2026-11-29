import { apiClient, apiErrorMessage, unwrapFirst } from "../Api/apiClient";

export const getPetById = async (petId) => {
  try {
    const response = await apiClient.get(`/pets/${encodeURIComponent(petId)}`);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Failed to fetch pet details"));
  }
};
