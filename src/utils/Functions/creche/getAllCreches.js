import { fetchCollectionPage } from "../Api/fetchCollectionPage";
import { apiErrorMessage } from "../Api/apiClient";

/** Admin: one page of creche listings (any verification status; the admin's own are on page 0). Returns { items, hasMore }. */
export const getCrechesPage = async (pageNo = 0, pageSize = 50) => {
  try {
    return await fetchCollectionPage("/creches", { pageNo, pageSize });
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Something went wrong. Please try again."));
  }
};
