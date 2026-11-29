import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

export const createCrecheBooking = async (bookingData) => {
  try {
    const response = await apiClient.post("/bookings/creches", bookingData);
    assertOk(response, "Failed to create booking");
    return response.data;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Failed to create booking"));
  }
};
