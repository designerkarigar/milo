import { apiClient, assertOk, unwrapRecord } from "../Api/apiClient";

/**
 * POST /pets. `location` is omitted on purpose: the backend defaults a new pet's
 * location to the owner's profile location.
 */
export const createPet = async ({ name, imageUrl }) => {
  const payload = {
    name,
    photos: [
      {
        isProfile: true,
        url: imageUrl,
      },
    ],
  };

  const response = await apiClient.post("/pets", payload);
  assertOk(response, "We couldn't add your pet. Please try again.");
  return unwrapRecord(response);
};
