import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { bookAppointment, getAppointmentRequirements, listAppointmentTypes, searchAppointmentCenters } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { formatFee, missingRequiredDocuments, registrationAppointmentTypes } from "../../utils/Functions/PetServices/ownerJourneyRules";
import { DocumentChecklist } from "./DocumentChecklist";
import { SlotPicker } from "./SlotPicker";

const NEAR_ME_RADIUS_KM = 50;

/**
 * Registration appointment: appointment type → center (near me or by city) → requirements (fee, documents,
 * cancellation) → slot → documents (when the type needs them before booking) → book.
 */
export const BookAppointmentPanel = ({ petId, onBooked, onCancel }) => {
  const [types, setTypes] = useState(null);
  const [typeCode, setTypeCode] = useState("");
  const [city, setCity] = useState("");
  const [centers, setCenters] = useState(null);
  const [searching, setSearching] = useState(false);
  const [center, setCenter] = useState(null);
  const [requirements, setRequirements] = useState(null);
  const [slot, setSlot] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listAppointmentTypes()
      .then((list) => {
        const usable = registrationAppointmentTypes(list);
        setTypes(usable);
        if (usable.length === 1) setTypeCode(usable[0].code);
      })
      .catch((err) => {
        toast.error(err.message);
        setTypes([]);
      });
  }, []);

  useEffect(() => {
    setCenter(null);
    setCenters(null);
  }, [typeCode]);

  useEffect(() => {
    setRequirements(null);
    setSlot(null);
    setDocuments([]);
    if (!center) return;
    getAppointmentRequirements(center.uid, typeCode)
      .then(setRequirements)
      .catch((err) => toast.error(err.message));
  }, [center, typeCode]);

  const search = async (query) => {
    setSearching(true);
    try {
      setCenters(await searchAppointmentCenters({ appointmentType: typeCode, ...query }));
    } catch (err) {
      toast.error(err.message);
      setCenters([]);
    } finally {
      setSearching(false);
    }
  };

  const searchNearMe = () => {
    if (!navigator.geolocation) {
      toast.error("Your browser can't share a location. Search by city instead.");
      return;
    }
    setSearching(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => search({ lat: pos.coords.latitude, long: pos.coords.longitude, radiusKm: NEAR_ME_RADIUS_KM }),
      () => {
        setSearching(false);
        toast.error("We couldn't get your location. Search by city instead.");
      },
      { timeout: 10000 }
    );
  };

  const uploadsFirst = requirements?.documentsMode === "UPLOAD_BEFORE_BOOKING";
  const missing = uploadsFirst ? missingRequiredDocuments(requirements?.documents, documents) : [];

  const book = async () => {
    setSaving(true);
    try {
      const booked = await bookAppointment({ centerId: center.uid, appointmentType: typeCode, petId, date: slot.date, slotStart: slot.slotStart, documents: uploadsFirst ? documents : undefined, notes });
      toast.success(booked?.bookingStatus === "CONFIRMED" ? "Appointment confirmed." : "Appointment requested. The center will confirm it.");
      onBooked();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pf-card">
      <h3 className="pf-address-title">Book a registration appointment</h3>

      {types === null ? <p className="pf-hint">Loading…</p> : null}
      {types && !types.length ? <p className="pc-alert">Registration appointments aren't available yet. You can still upload a certificate you already have.</p> : null}
      {types && types.length > 1 ? (
        <label className="pf-field" htmlFor="appt-type" style={{ marginTop: 10 }}>
          <span>Appointment</span>
          <select id="appt-type" value={typeCode} onChange={(e) => setTypeCode(e.target.value)}>
            <option value="">Choose…</option>
            {types.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {types?.length === 1 ? <p className="pf-hint">{types[0].label}</p> : null}

      {typeCode ? (
        <>
          <h4 className="pf-subhead">1. Choose a center</h4>
          <div className="pc-upload">
            <button type="button" className="pf-btn ghost" onClick={searchNearMe} disabled={searching}>
              Near me
            </button>
            <form
              className="pc-upload"
              style={{ marginTop: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (city.trim()) search({ city: city.trim() });
              }}
            >
              <label className="pf-field" htmlFor="center-city">
                <span>or city</span>
                <input id="center-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Noida" />
              </label>
              <button type="submit" className="pf-btn ghost" disabled={searching || !city.trim()}>
                Search
              </button>
            </form>
          </div>
          {searching ? <p className="pf-hint">Searching…</p> : null}
          {centers && !centers.length && !searching ? <p className="pf-hint">No centers found. Try another city.</p> : null}
          {(centers || []).map((c) => (
            <button key={c.uid} type="button" className={`pc-choice${center?.uid === c.uid ? " active" : ""}`} aria-pressed={center?.uid === c.uid} onClick={() => setCenter(c)}>
              <span>
                <strong>{c.name}</strong>
                <br />
                <span className="pc-muted">{[c.organization, c.location?.address, c.location?.city].filter(Boolean).join(", ")}</span>
              </span>
              {typeof c.distanceKm === "number" ? <span className="pc-muted">{c.distanceKm} km</span> : null}
            </button>
          ))}
        </>
      ) : null}

      {center && requirements ? (
        <>
          <h4 className="pf-subhead">2. What to know</h4>
          <div className="pc-row">
            <span>Fee</span>
            <span>{formatFee(requirements.fee)}</span>
          </div>
          {requirements.fee?.note ? <p className="pf-hint">{requirements.fee.note}</p> : null}
          <div className="pc-row">
            <span>Cancel or reschedule</span>
            <span>{requirements.cancelCutoffHours ? `up to ${requirements.cancelCutoffHours} h before` : "any time before"}</span>
          </div>
          {!uploadsFirst && requirements.documents?.length ? (
            <div className="pc-row">
              <span>Bring to the appointment</span>
              <span>{requirements.documents.map((d) => d.label + (d.required ? "" : " (optional)")).join(", ")}</span>
            </div>
          ) : null}

          <h4 className="pf-subhead">3. Pick a time</h4>
          <SlotPicker centerId={center.uid} appointmentType={typeCode} value={slot} onChange={setSlot} />

          {uploadsFirst ? (
            <>
              <h4 className="pf-subhead">4. Upload documents</h4>
              <DocumentChecklist requirements={requirements.documents} documents={documents} onChange={setDocuments} process="APPOINTMENT_BOOKING" petId={petId} onError={toast.error} />
            </>
          ) : null}

          <label className="pf-field" htmlFor="appt-notes" style={{ marginTop: 14 }}>
            <span>Note for the center (optional)</span>
            <textarea id="appt-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </>
      ) : null}

      {missing.length ? <p className="pf-hint">Still needed: {missing.map((r) => r.label).join(", ")}</p> : null}
      <div className="pf-actions">
        <button type="button" className="pf-btn primary" disabled={!slot || saving || missing.length > 0} onClick={book}>
          {saving ? "Booking…" : slot ? `Book ${slot.slotStart} on ${slot.date}` : "Book appointment"}
        </button>
        <button type="button" className="pf-btn ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </div>
  );
};

export default BookAppointmentPanel;
