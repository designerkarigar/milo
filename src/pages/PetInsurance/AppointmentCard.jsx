import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { cancelAppointment, getAppointmentRequirements, rescheduleAppointment } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { canChangeAppointment, formatFee } from "../../utils/Functions/PetServices/ownerJourneyRules";
import { SlotPicker } from "./SlotPicker";
import { StatusBadge } from "./StatusBadge";

/** The pet's registration appointment with cancel / reschedule while the cutoff allows it. */
export const AppointmentCard = ({ appointment, onChanged }) => {
  const [rules, setRules] = useState(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [slot, setSlot] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!appointment?.serviceUID || !appointment?.appointmentType) return;
    getAppointmentRequirements(appointment.serviceUID, appointment.appointmentType)
      .then(setRules)
      .catch(() => setRules(null)); // only decides whether to offer cancel / reschedule; the backend re-checks
  }, [appointment]);

  if (!appointment) return null;
  const changeable = canChangeAppointment(appointment, rules?.cancelCutoffHours);

  const run = async (work, done) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setRescheduling(false);
      setSlot(null);
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    if (!window.confirm("Cancel this appointment?")) return;
    run(() => cancelAppointment(appointment.uid), "Appointment cancelled.");
  };

  return (
    <div className="pc-step">
      <h3>Appointment</h3>
      <div className="pc-row">
        <span>{appointment.appointmentTypeLabel || appointment.appointmentType}</span>
        <StatusBadge status={appointment.bookingStatus} />
      </div>
      <div className="pc-row">
        <span>Where</span>
        <span>{appointment.centerName || "—"}</span>
      </div>
      <div className="pc-row">
        <span>When</span>
        <span>{Number(appointment.appointmentAt) ? new Date(Number(appointment.appointmentAt)).toLocaleString() : "—"}</span>
      </div>
      {appointment.fee ? (
        <div className="pc-row">
          <span>Fee</span>
          <span>{formatFee(appointment.fee)}</span>
        </div>
      ) : null}
      {appointment.requiredDocuments?.length ? <p className="pf-hint">Bring: {appointment.requiredDocuments.map((d) => d.label).join(", ")}</p> : null}
      {changeable && !rescheduling ? (
        <div className="pf-actions">
          <button type="button" className="pf-btn ghost" disabled={busy} onClick={() => setRescheduling(true)}>
            Reschedule
          </button>
          <button type="button" className="pf-btn danger" disabled={busy} onClick={cancel}>
            Cancel appointment
          </button>
        </div>
      ) : null}
      {rescheduling ? (
        <>
          <SlotPicker centerId={appointment.serviceUID} appointmentType={appointment.appointmentType} value={slot} onChange={setSlot} />
          <div className="pf-actions">
            <button type="button" className="pf-btn primary" disabled={!slot || busy} onClick={() => run(() => rescheduleAppointment(appointment.uid, slot.date, slot.slotStart), "Appointment moved.")}>
              {busy ? "Saving…" : slot ? `Move to ${slot.slotStart} on ${slot.date}` : "Pick a new time"}
            </button>
            <button type="button" className="pf-btn ghost" disabled={busy} onClick={() => setRescheduling(false)}>
              Keep current time
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default AppointmentCard;
