import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { StyledLostFoundReunitedModal } from "./styledComponent";
import { StyledEditReportFields } from "./lostFoundEditStyled";
import { PetLookupDatalists, PET_BREED_LIST_ID } from "../../components/PetLookupDatalists";

const GENDERS = [
  { value: "", label: "Unknown" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

/** Form values from a (normalized) report. */
export const reportToEditForm = (report) => ({
  name: report?.name || "",
  breed: report?.breed || "",
  gender: String(report?.gender || "").toLowerCase(),
  color: report?.color || "",
  description: report?.description || "",
  contactDetails: report?.contactDetails || "",
  phoneContactAllowed: Boolean(report?.phoneContactAllowed),
  emailContactAllowed: Boolean(report?.emailContactAllowed),
  location: {
    address: report?.location?.address || "",
    city: report?.location?.city || "",
    state: report?.location?.state || "",
    zip: report?.location?.zip || "",
    country: report?.location?.country || "",
    // keep the original coordinates so an edit doesn't move the pin
    lat: report?.location?.lat ?? "",
    long: report?.location?.long ?? "",
  },
});

export const validateReportEdit = (form) => {
  const errors = {};
  if (!String(form.location?.city || "").trim()) errors.city = "City is required.";
  if (String(form.description || "").length > 2000) errors.description = "Keep it under 2000 characters.";
  const contact = String(form.contactDetails || "").trim();
  if ((form.phoneContactAllowed || form.emailContactAllowed) && !contact) errors.contactDetails = "Add contact details to share them.";
  return errors;
};

/** Owner edits the details of their report. Calls onSave(formValues); the parent persists. */
export function LostFoundEditReportModal({ isOpen, report, onClose, onSave, submitting }) {
  const [form, setForm] = useState(() => reportToEditForm(report));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      setForm(reportToEditForm(report));
      setErrors({});
    }
  }, [isOpen, report]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, submitting]);

  if (!isOpen || typeof document === "undefined") return null;

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const setLoc = (key, value) => setForm((prev) => ({ ...prev, location: { ...prev.location, [key]: value } }));

  const handleSave = () => {
    if (submitting) return;
    const found = validateReportEdit(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    onSave(form);
  };

  return createPortal(
    <StyledLostFoundReunitedModal>
      <div className="modal-overlay" role="presentation" onClick={() => !submitting && onClose()}>
        <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="lnf-edit-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="close-button" onClick={onClose} disabled={submitting} aria-label="Close">
            ×
          </button>
          <h2 id="lnf-edit-title" className="modal-title">
            Edit report
          </h2>
          <p className="modal-sub">Keep the details accurate so people can recognise the pet.</p>

          <StyledEditReportFields>
            <label htmlFor="lnf-edit-name">
              Pet name
              <input id="lnf-edit-name" value={form.name} maxLength={80} onChange={(e) => set("name", e.target.value)} />
            </label>
            <label htmlFor="lnf-edit-breed">
              Breed
              <input id="lnf-edit-breed" value={form.breed} maxLength={80} list={PET_BREED_LIST_ID} onChange={(e) => set("breed", e.target.value)} />
              <PetLookupDatalists petType={report?.petType} />
            </label>
            <label htmlFor="lnf-edit-color">
              Colour
              <input id="lnf-edit-color" value={form.color} maxLength={60} onChange={(e) => set("color", e.target.value)} />
            </label>
            <label htmlFor="lnf-edit-gender">
              Gender
              <select id="lnf-edit-gender" value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="wide" htmlFor="lnf-edit-description">
              Description
              <textarea id="lnf-edit-description" value={form.description} maxLength={2000} onChange={(e) => set("description", e.target.value)} />
              {errors.description ? <em className="error">{errors.description}</em> : null}
            </label>
            <label className="wide" htmlFor="lnf-edit-address">
              Last seen / found at
              <input id="lnf-edit-address" value={form.location.address} onChange={(e) => setLoc("address", e.target.value)} />
            </label>
            <label htmlFor="lnf-edit-city">
              City *
              <input id="lnf-edit-city" value={form.location.city} onChange={(e) => setLoc("city", e.target.value)} aria-invalid={Boolean(errors.city)} />
              {errors.city ? <em className="error">{errors.city}</em> : null}
            </label>
            <label htmlFor="lnf-edit-zip">
              PIN / ZIP
              <input id="lnf-edit-zip" value={form.location.zip} onChange={(e) => setLoc("zip", e.target.value)} />
            </label>
            <label htmlFor="lnf-edit-state">
              State
              <input id="lnf-edit-state" value={form.location.state} onChange={(e) => setLoc("state", e.target.value)} />
            </label>
            <label htmlFor="lnf-edit-country">
              Country
              <input id="lnf-edit-country" value={form.location.country} onChange={(e) => setLoc("country", e.target.value)} />
            </label>
            <label className="wide" htmlFor="lnf-edit-contact">
              Contact details
              <input id="lnf-edit-contact" value={form.contactDetails} placeholder="Phone or email" onChange={(e) => set("contactDetails", e.target.value)} />
              {errors.contactDetails ? <em className="error">{errors.contactDetails}</em> : null}
            </label>
            <label className="check" htmlFor="lnf-edit-phone-ok">
              <input id="lnf-edit-phone-ok" type="checkbox" checked={form.phoneContactAllowed} onChange={(e) => set("phoneContactAllowed", e.target.checked)} />
              Show my phone
            </label>
            <label className="check" htmlFor="lnf-edit-email-ok">
              <input id="lnf-edit-email-ok" type="checkbox" checked={form.emailContactAllowed} onChange={(e) => set("emailContactAllowed", e.target.checked)} />
              Show my email
            </label>
          </StyledEditReportFields>

          <div className="actions">
            <button type="button" className="btn ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="button" className="btn primary" onClick={handleSave} disabled={submitting}>
              {submitting ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </StyledLostFoundReunitedModal>,
    document.body
  );
}

export default LostFoundEditReportModal;
