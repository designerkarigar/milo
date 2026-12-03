import { apiClient, apiErrorMessage, assertOk } from "../../Api/apiClient";

/**
 * PUT /manageBookings/updateStatus?uid&status — listing owner (or admin) changes a booking's status.
 * Providers must follow the booking lifecycle (backend BOOKING_STATUS_TRANSITIONS); errors come back as
 * HTTP 200 + status:"error" and are thrown with the backend message.
 */
export const manageBookings = async (status, uid) => {
  try {
    const response = await apiClient.put("/manageBookings/updateStatus", null, { params: { uid, status } });
    assertOk(response, "Could not update the booking.");
    return response;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Could not update the booking."));
  }
};
