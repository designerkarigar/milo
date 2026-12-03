import { apiClient, unwrapFirst, apiErrorMessage } from "../Api/apiClient";

/** Admin: one vet by uid, including unverified listings. */
export const getVetDetails = async (uid) => {
  try {
    const response = await apiClient.get(`/vets/${encodeURIComponent(uid)}`);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
