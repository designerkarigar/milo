import { apiClient, unwrapFirst } from "../Api/apiClient";

/** Admin: one vet by uid, including unverified listings. */
export const getVetDetails = async (uid) => {
  try {
    const response = await apiClient.get(`/vets/${encodeURIComponent(uid)}`);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(err);
  }
};
