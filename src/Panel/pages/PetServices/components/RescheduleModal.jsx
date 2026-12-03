import React, { useCallback, useEffect, useRef, useState } from "react";
import { CButton, CFormInput, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle } from "@coreui/react";
import { getAppointmentAvailability } from "../../../../utils/Functions/PetServices/petServicesApi";
import { addDaysLocal, formatDateTime, toLocalDate } from "../../../../utils/Functions/PetServices/petServicesRules";

/** Slot picker fed by getAppointmentAvailability (7 days from the chosen date). onPick(date, slotStart) may throw. */
const RescheduleModal = ({ appointment, onPick, onClose }) => {
  const [from, setFrom] = useState(toLocalDate());
  const [availability, setAvailability] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    if (!appointment) return;
    const request = ++latestRequest.current; // ignore slots for a date the admin already moved away from
    setAvailability(null);
    setError("");
    try {
      const result = await getAppointmentAvailability(appointment.serviceUID, appointment.appointmentType, from, 7);
      if (request === latestRequest.current) setAvailability(result);
    } catch (err) {
      if (request !== latestRequest.current) return;
      setAvailability({ days: [] });
      setError(err.message);
    }
  }, [appointment, from]);

  useEffect(() => {
    setSelected(null);
    load();
  }, [load]);

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      await onPick(selected.date, selected.slotStart);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const days = availability?.days || [];
  return (
    <CModal visible={Boolean(appointment)} onClose={busy ? undefined : onClose} size="lg">
      <CModalHeader>
        <CModalTitle>Reschedule</CModalTitle>
      </CModalHeader>
      <CModalBody>
        {appointment ? (
          <p className="small">
            {appointment.petName || appointment.petId} · {appointment.appointmentTypeLabel || appointment.appointmentType} · now {formatDateTime(appointment.appointmentAt)}
          </p>
        ) : null}
        <div className="d-flex gap-2 align-items-end mb-3">
          <CFormInput id="reschedule-show-slots-from" type="date" label="Show slots from" value={from} min={toLocalDate()} onChange={(e) => setFrom(e.target.value)} style={{ maxWidth: 200 }} />
          <CButton size="sm" color="secondary" variant="outline" onClick={() => setFrom(addDaysLocal(from, 7))}>
            Next 7 days
          </CButton>
          {availability?.timezone ? <span className="small text-medium-emphasis">Times in {availability.timezone}</span> : null}
        </div>
        {availability === null ? <p className="small text-medium-emphasis">Loading slots…</p> : null}
        {availability && days.every((d) => d.slots.length === 0) ? <p className="small text-medium-emphasis">No open slots in these days.</p> : null}
        {days
          .filter((d) => d.slots.length > 0)
          .map((d) => (
            <div key={d.date} className="mb-2">
              <div className="small fw-semibold">{d.date}</div>
              <div className="d-flex flex-wrap gap-1">
                {d.slots.map((s) => {
                  const active = selected?.date === d.date && selected?.slotStart === s.slotStart;
                  return (
                    <CButton
                      key={s.slotStart}
                      size="sm"
                      color="primary"
                      variant={active ? undefined : "outline"}
                      disabled={s.remaining <= 0}
                      aria-pressed={active}
                      title={`${s.remaining} place(s) left`}
                      onClick={() => setSelected({ date: d.date, slotStart: s.slotStart })}
                    >
                      {s.slotStart}
                    </CButton>
                  );
                })}
              </div>
            </div>
          ))}
        {error ? (
          <div className="text-danger small mt-2" role="alert">
            {error}
          </div>
        ) : null}
      </CModalBody>
      <CModalFooter>
        <CButton color="secondary" variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </CButton>
        <CButton color="primary" disabled={busy || !selected} onClick={confirm}>
          {busy ? "Saving…" : selected ? `Move to ${selected.slotStart} on ${selected.date}` : "Pick a slot"}
        </CButton>
      </CModalFooter>
    </CModal>
  );
};

export default RescheduleModal;
