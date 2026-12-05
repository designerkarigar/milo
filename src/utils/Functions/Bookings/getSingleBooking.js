import { apiClient, apiErrorMessage, responseBody } from "../Api/apiClient";

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/** One booking (GET /bookings/{serviceType}/{uid}), or undefined when there is none. Throws with the API's message. */
export const getSingleBookings = async (serviceType, UID) => {
  let body;
  try {
    body = responseBody(
      await apiClient.get(`/bookings/${encodeURIComponent(serviceType)}/${encodeURIComponent(UID)}`)
    );
  } catch (err) {
    throw new Error(apiErrorMessage(err, FALLBACK_MESSAGE));
  }
  if (body?.status === "error") throw new Error(body.message || FALLBACK_MESSAGE);
  return Array.isArray(body?.record) ? body.record[0] : undefined;
};
