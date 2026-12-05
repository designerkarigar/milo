import React, { useState } from "react";
import { CButton } from "@coreui/react";
import { toast } from "react-toastify";
import { manageBookings } from "../../../utils/Functions/Bookings/ManageBookings/manageBookings";
import { setBookingVerified } from "../../../utils/Functions/Admin/bookingVerificationApi";
import { BOOKING_MOVES, bookingMovesFor } from "../../../utils/Functions/Admin/bookingRowActions";

/**
 * Status moves (Confirm / Reject / Complete / Cancel) and Verify / Unverify for one booking list row. Nothing reloads:
 * `onChanged(patch)` receives the changed fields so the list updates the row in place. Clicks don't reach the row
 * (which opens the booking detail page).
 */
const BookingRowActions = ({ booking, onChanged }) => {
  const [busy, setBusy] = useState("");
  if (!booking?.uid) return null;
  const who = booking.name || booking.userName || "this customer";
  const verified = booking.verified === true;

  const act = async (key, request, patch, done) => {
    setBusy(key);
    try {
      await request();
      toast.success(done);
      onChanged?.(patch);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  const move = (status) => {
    const spec = BOOKING_MOVES[status];
    if (!window.confirm(`${spec.label} the booking for ${who}? The customer is notified.`)) return;
    act(status, () => manageBookings(status, booking.uid), { status }, spec.done);
  };

  const toggleVerified = () =>
    act("verify", () => setBookingVerified(booking.uid, !verified), { verified: !verified }, verified ? "Verification removed." : "Booking verified.");

  // Keep clicks and Enter/Space on the buttons from also opening the row.
  const stop = (e) => e.stopPropagation();
  return (
    <span className="d-inline-flex gap-1 text-nowrap" onClick={stop} onKeyDown={stop} role="group" aria-label={`Actions for the booking for ${who}`}>
      {bookingMovesFor(booking).map((status) => (
        <CButton key={status} size="sm" variant="outline" color={BOOKING_MOVES[status].color} disabled={Boolean(busy)} onClick={() => move(status)}>
          {busy === status ? "Saving…" : BOOKING_MOVES[status].label}
        </CButton>
      ))}
      <CButton size="sm" variant="ghost" color={verified ? "warning" : "success"} disabled={Boolean(busy)} onClick={toggleVerified}>
        {busy === "verify" ? "Saving…" : verified ? "Unverify" : "Verify"}
      </CButton>
    </span>
  );
};

export default BookingRowActions;
