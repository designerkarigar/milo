import { apiClient, unwrapRecord } from "../Api/apiClient";

export const loggedInUser = async () => {
  try {
    const response = await apiClient.get("/loggedInUser");
    return unwrapRecord(response) || response.data;
  } catch (err) {
    throw new Error("Network Error");
  }
};
