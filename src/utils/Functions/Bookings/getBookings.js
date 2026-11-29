import { apiClient, apiErrorMessage, unwrapList } from "../Api/apiClient";

/** Bookings made by the signed-in user. */
export const getBookings = async (pageNo = 0, pageSize = 20) => {
  try {
    const response = await apiClient.get("/bookings", {
      params: { useQueryFilter: false, pageNo, pageSize },
    });
    return unwrapList(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Failed to fetch bookings"));
  }
};
