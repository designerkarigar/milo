import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";

/**
 * Admin: mark a booking as checked / genuine (PUT /admin/verify/bookings?uid&verified). The backend stamps
 * verifiedAt + verifiedBy (cleared on unverify); clients can't set these through any other route.
 */
export const setBookingVerified = async (uid, verified) => {
  try {
    const response = await apiClient.put("/admin/verify/bookings", null, { params: { uid, verified: String(Boolean(verified)) } });
    assertOk(response, "We couldn't update the verification.");
    return response;
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't update the verification."));
  }
};

/** "Verified by admin on 3 Dec 2026" / null. */
export const bookingVerificationText = (booking) => {
  if (booking?.verified !== true) return null;
  const at = Number(booking.verifiedAt);
  const when = Number.isFinite(at) && at > 0 ? new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
  return ["Verified", booking.verifiedBy ? `by ${booking.verifiedBy}` : "", when ? `on ${when}` : ""].filter(Boolean).join(" ");
};
