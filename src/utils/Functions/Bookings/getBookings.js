import { apiClient, apiErrorMessage, unwrapList } from "../Api/apiClient";

/**
 * One page of bookings made by the signed-in user: { items, hasMore }.
 *
 * The backend read scope also covers bookings the user RECEIVED as a provider (serviceOwner = me) — those belong to
 * /provider-bookings. The request asks for `userName = me`, and rows that still aren't mine are dropped as a safeguard.
 * `hasMore` comes from the unfiltered page size, so dropped rows never end paging early.
 */
export const getBookings = async (pageNo = 0, pageSize = 20) => {
  const me = localStorage.getItem("username");
  try {
    const response = await apiClient.get("/bookings", {
      params: { useQueryFilter: false, pageNo, pageSize, ...(me ? { userName: me } : {}) },
    });
    const rows = unwrapList(response);
    return {
      items: me ? rows.filter((b) => !b?.userName || b.userName === me) : rows,
      hasMore: rows.length === pageSize,
    };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Failed to fetch bookings"));
  }
};
