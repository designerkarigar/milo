import React, { useCallback, useEffect, useRef, useState } from "react";
import { getAppointmentAvailability } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { todayYmd } from "../../utils/Functions/PetServices/ownerJourneyRules";

const addDays = (ymd, days) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return todayYmd(new Date(y, m - 1, d + days));
};

/** Open slots of one center + appointment type, 7 days at a time. `value` = { date, slotStart } | null. */
export const SlotPicker = ({ centerId, appointmentType, value, onChange }) => {
  const [from, setFrom] = useState(todayYmd());
  const [availability, setAvailability] = useState(null);
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current; // a slower reply for an older week must not win
    setAvailability(null);
    setError("");
    try {
      const result = await getAppointmentAvailability(centerId, appointmentType, from, 7);
      if (request === latestRequest.current) setAvailability(result);
    } catch (err) {
      if (request !== latestRequest.current) return;
      setAvailability({ days: [] });
      setError(err.message);
    }
  }, [centerId, appointmentType, from]);

  useEffect(() => {
    load();
  }, [load]);

  const days = (availability?.days || []).filter((d) => d.slots.some((s) => s.remaining > 0));
  return (
    <div>
      <div className="pc-upload">
        <label className="pf-field" htmlFor="slots-from">
          <span>Show slots from</span>
          <input id="slots-from" type="date" min={todayYmd()} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <button type="button" className="pf-btn ghost" onClick={() => setFrom(addDays(from, 7))}>
          Next 7 days
        </button>
        {availability?.timezone ? <span className="pc-muted">Times in {availability.timezone}</span> : null}
      </div>
      {availability === null ? <p className="pf-hint">Loading slots…</p> : null}
      {availability && !days.length && !error ? <p className="pf-hint">No open slots in these 7 days. Try the next week.</p> : null}
      {error ? <p className="pf-error">{error}</p> : null}
      {days.map((d) => (
        <div key={d.date} className="pc-slots-day">
          <strong>{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</strong>
          <div className="pc-slots" role="group" aria-label={`Slots on ${d.date}`}>
            {d.slots
              .filter((s) => s.remaining > 0)
              .map((s) => {
                const active = value?.date === d.date && value?.slotStart === s.slotStart;
                return (
                  <button
                    key={s.slotStart}
                    type="button"
                    className={`pf-chip${active ? " active" : ""}`}
                    aria-pressed={active}
                    title={`${s.remaining} place(s) left`}
                    onClick={() => onChange({ date: d.date, slotStart: s.slotStart })}
                  >
                    {s.slotStart}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
};

export default SlotPicker;
