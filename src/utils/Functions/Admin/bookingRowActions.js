/**
 * Admin status moves offered on a booking list row (All Bookings, one listing's bookings). Admins may set any status
 * on the server (PUT /manageBookings/updateStatus); the list offers only the usual next steps of an open booking.
 * REJECTED, CANCELED, EXPIRED, COMPLETED and NO_SHOW are final — no moves, only Verify / Unverify. Every move notifies
 * the customer (backend BOOKING_STATUS_CHANGED).
 */
export const BOOKING_MOVES = {
  CONFIRMED: { label: "Confirm", color: "success", done: "Booking confirmed." },
  REJECTED: { label: "Reject", color: "danger", done: "Booking rejected." },
  COMPLETED: { label: "Complete", color: "secondary", done: "Booking marked completed." },
  CANCELED: { label: "Cancel", color: "danger", done: "Booking cancelled." },
};

const NEXT_MOVES = {
  CREATED: ["CONFIRMED", "REJECTED", "CANCELED"],
  CONFIRMED: ["COMPLETED", "CANCELED"],
  APPROVED: ["COMPLETED", "CANCELED"],
  IN_PROGRESS: ["COMPLETED", "CANCELED"],
};

/**
 * Moves offered for a booking in its current status (case-insensitive); [] when final or unknown. List rows carry the
 * status as `status` (getAllBookings maps bookingStatus → status); raw records as `bookingStatus`.
 */
export const bookingMovesFor = (booking) => NEXT_MOVES[String(booking?.status || booking?.bookingStatus || "").toUpperCase()] || [];
