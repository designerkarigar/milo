import { manageBookings } from "./ManageBookings/manageBookings";

// Mirrors backend BOOKING_SELF_SERVICE_CONFIG: the customer may only cancel (no edit / reschedule), while the booking
// is pending and its service day (fromDate for stays, else bookingDate) hasn't ended. The backend has the final say.
export const CUSTOMER_CANCELLABLE_STATUSES = ["CREATED", "CONFIRMED", "APPROVED"];

const parseDDMMYYYY = (value) => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value || "").trim());
  if (!match) return null;
  const [, d, m, y] = match.map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};

const serviceDay = (booking) =>
  parseDDMMYYYY(booking.fromDate) || parseDDMMYYYY(booking.bookingDate) || parseDDMMYYYY(booking.date);

export const canCustomerCancel = (booking, now = new Date()) => {
  if (!booking || !booking.uid) return false;
  if (!CUSTOMER_CANCELLABLE_STATUSES.includes(booking.bookingStatus || "CREATED")) return false;
  const day = serviceDay(booking);
  if (!day) return true;
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return now < dayEnd;
};

/** Cancels the signed-in customer's own booking; throws with the backend message when refused. */
export const cancelMyBooking = (uid) => manageBookings("CANCELED", uid);
