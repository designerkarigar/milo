import { apiClient, unwrapFirst } from "../Api/apiClient";

/** Admin: one creche by uid, including unverified listings. */
const getCrecheDetails = async (uid) => {
  try {
    const response = await apiClient.get(`/creches/${encodeURIComponent(uid)}`);
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(err);
  }
};

export default getCrecheDetails;
