import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { listDocumentRequirements, resubmitPetRegistration, submitPetRegistration } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { buildRegistrationBody, missingRequiredDocuments, todayYmd } from "../../utils/Functions/PetServices/ownerJourneyRules";
import { DocumentChecklist } from "./DocumentChecklist";

const PROCESS = "REGISTRATION_CERTIFICATE";

/**
 * Submit the municipal registration certificate (first time or renewal), or fix a rejected one.
 * `registration` = the current record when resubmitting (its details and files are pre-filled).
 */
export const CertificatePanel = ({ petId, mode, source, registration, onSaved, onCancel }) => {
  const resubmit = mode === "RESUBMIT" && registration;
  const [requirements, setRequirements] = useState(null);
  const [form, setForm] = useState({
    corporationName: resubmit ? registration.corporationName || "" : "",
    registrationNumber: resubmit ? registration.registrationNumber || "" : "",
    issueDate: resubmit ? registration.issueDate || "" : "",
    expiryDate: resubmit ? registration.expiryDate || "" : "",
  });
  const [documents, setDocuments] = useState(resubmit ? (registration.documents || []).filter((d) => d.reviewStatus !== "REJECTED") : []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listDocumentRequirements(PROCESS)
      .then(setRequirements)
      .catch((err) => {
        setRequirements([]);
        setError(err.message);
      });
  }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const missing = missingRequiredDocuments(requirements, documents);

  const submit = async (e) => {
    e.preventDefault();
    const built = buildRegistrationBody(form);
    if (built.error) {
      setError(built.error);
      return;
    }
    if (missing.length) {
      setError(`Upload: ${missing.map((r) => r.label).join(", ")}.`);
      return;
    }
    setError("");
    setSaving(true);
    try {
      if (resubmit) await resubmitPetRegistration(registration.uid, { ...built.body, documents });
      else await submitPetRegistration({ petId, ...source, ...built.body, documents });
      toast.success("Certificate sent for verification.");
      onSaved();
    } catch (err) {
      setError(err.errors?.length ? err.errors.map((x) => x.message).join(" ") : err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="pf-card" onSubmit={submit} noValidate>
      <h3 className="pf-address-title">{resubmit ? "Fix your registration certificate" : "Upload the registration certificate"}</h3>
      {resubmit && registration.decisionReason ? <p className="pc-alert bad">Why it was rejected: {registration.decisionReason}</p> : null}
      {source?.source === "VIA_APPOINTMENT" ? <p className="pf-hint">From your registration appointment.</p> : null}
      <div className="pf-grid" style={{ marginTop: 12 }}>
        <label className="pf-field wide" htmlFor="reg-corp">
          <span>Issued by (municipal corporation) *</span>
          <input id="reg-corp" maxLength={150} value={form.corporationName} onChange={(e) => set("corporationName", e.target.value)} placeholder="e.g. Noida Authority" />
        </label>
        <label className="pf-field" htmlFor="reg-number">
          <span>Registration number *</span>
          <input id="reg-number" maxLength={40} value={form.registrationNumber} onChange={(e) => set("registrationNumber", e.target.value)} />
        </label>
        <label className="pf-field" htmlFor="reg-issue">
          <span>Issue date *</span>
          <input id="reg-issue" type="date" max={todayYmd()} value={form.issueDate} onChange={(e) => set("issueDate", e.target.value)} />
        </label>
        <label className="pf-field" htmlFor="reg-expiry">
          <span>Valid until (if printed)</span>
          <input id="reg-expiry" type="date" min={form.issueDate || undefined} value={form.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} />
        </label>
      </div>
      <h4 className="pf-subhead">Documents</h4>
      {requirements === null ? <p className="pf-hint">Loading…</p> : <DocumentChecklist requirements={requirements} documents={documents} onChange={setDocuments} process={PROCESS} petId={petId} onError={setError} />}
      {error ? (
        <p className="pf-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      ) : null}
      <div className="pf-actions">
        <button type="submit" className="pf-btn primary" disabled={saving || requirements === null}>
          {saving ? "Sending…" : "Send for verification"}
        </button>
        <button type="button" className="pf-btn ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default CertificatePanel;
