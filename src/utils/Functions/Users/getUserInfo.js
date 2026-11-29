import { apiClient, unwrapFirst } from "../Api/apiClient";

/** Admin: fetch one user record by userName. */
export const getUserInfo = async (userName) => {
  if (!userName) {
    throw new Error("userName is required");
  }
  try {
    const response = await apiClient.get("/user", {
      params: { useQueryFilter: true, userName },
    });
    return unwrapFirst(response);
  } catch (err) {
    throw new Error(err);
  }
};
