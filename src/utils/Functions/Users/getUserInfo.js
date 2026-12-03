import { apiClient, apiErrorMessage, unwrapFirst } from "../Api/apiClient";

/**
 * Admin: one user record by userName, or null when there is none.
 * `useQueryFilter=true` reads everyone EXCEPT the caller, so the caller's own record is looked up without it.
 */
export const getUserInfo = async (userName) => {
  if (!userName) {
    throw new Error("userName is required");
  }
  try {
    const others = unwrapFirst(await apiClient.get("/user", { params: { useQueryFilter: true, userName } }));
    if (others?.userName === userName) return others;
    const own = unwrapFirst(await apiClient.get("/user", { params: { useQueryFilter: false, userName } }));
    return own?.userName === userName ? own : null;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Failed to fetch user details"));
  }
};
