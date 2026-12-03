import { apiClient, unwrapList, apiErrorMessage } from "../Api/apiClient";

/** The signed-in user's pets (backend scopes the list to the caller). */
export const getPets = async () => {
  try {
    const response = await apiClient.get("/pets", { params: { useQueryFilter: false } });
    return unwrapList(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
