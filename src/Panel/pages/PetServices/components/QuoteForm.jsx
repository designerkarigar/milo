import React, { useEffect, useState } from "react";
import { CButton, CCol, CFormInput, CFormTextarea, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle, CRow } from "@coreui/react";
import { buildQuotes, toLocalDate } from "../../../../utils/Functions/PetServices/petServicesRules";

const emptyQuote = () => ({ insurerName: "", planName: "", premiumAmount: "", currency: "INR", sumInsured: "", validUntil: "", coverageSummary: "" });

/** Existing quotes (epoch validUntil) → editable rows, so a revision starts from what the owner sees. */
const toRows = (quotes) =>
  (quotes || []).map((q) => ({
    insurerName: q.insurerName || "",
    planName: q.planName || "",
    premiumAmount: q.premium?.amount ?? "",
    currency: q.premium?.currency || "INR",
    sumInsured: q.sumInsured ?? "",
    validUntil: Number(q.validUntil) ? toLocalDate(new Date(Number(q.validUntil))) : "",
    coverageSummary: q.coverageSummary || "",
  }));

/** Share (or revise) 1-5 quotes. onSubmit(quotes, note) may throw to keep the form open. */
const QuoteForm = ({ visible, existingQuotes, onSubmit, onClose }) => {
  const [rows, setRows] = useState([emptyQuote()]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      const existing = toRows(existingQuotes);
      setRows(existing.length ? existing : [emptyQuote()]);
      setNote("");
      setError("");
    }
  }, [visible, existingQuotes]);

  const update = (i, key, value) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  const submit = async () => {
    const built = buildQuotes(rows);
    if (built.error) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(built.quotes, note.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <CModal visible={visible} onClose={busy ? undefined : onClose} size="lg">
      <CModalHeader>
        <CModalTitle>{existingQuotes?.length ? "Revise quotes" : "Share quotes"}</CModalTitle>
      </CModalHeader>
      <CModalBody>
        <p className="small text-medium-emphasis">The owner picks one quote; you then collect the premium offline. Sharing replaces any earlier quotes.</p>
        {rows.map((row, i) => (
          <div key={i} className="border rounded p-2 mb-2">
            <div className="d-flex justify-content-between align-items-center mb-1">
              <strong className="small">Quote {i + 1}</strong>
              {rows.length > 1 ? (
                <CButton size="sm" color="link" className="text-danger p-0" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                  Remove
                </CButton>
              ) : null}
            </div>
            <CRow className="g-2">
              <CCol md={6}>
                <CFormInput id={`quote-${i}-insurer`} size="sm" label="Insurer" maxLength={120} value={row.insurerName} onChange={(e) => update(i, "insurerName", e.target.value)} />
              </CCol>
              <CCol md={6}>
                <CFormInput id={`quote-${i}-plan`} size="sm" label="Plan" maxLength={120} value={row.planName} onChange={(e) => update(i, "planName", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormInput id={`quote-${i}-premium`} size="sm" type="number" min="0" step="any" label="Premium" value={row.premiumAmount} onChange={(e) => update(i, "premiumAmount", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id={`quote-${i}-currency`} size="sm" label="Currency" maxLength={3} value={row.currency} onChange={(e) => update(i, "currency", e.target.value.toUpperCase())} />
              </CCol>
              <CCol md={3}>
                <CFormInput id={`quote-${i}-sum-insured`} size="sm" type="number" min="0" step="any" label="Sum insured" value={row.sumInsured} onChange={(e) => update(i, "sumInsured", e.target.value)} />
              </CCol>
              <CCol md={4}>
                <CFormInput id={`quote-${i}-valid-until`} size="sm" type="date" min={toLocalDate()} label="Valid until" value={row.validUntil} onChange={(e) => update(i, "validUntil", e.target.value)} />
              </CCol>
              <CCol xs={12}>
                <CFormTextarea id={`quote-${i}-coverage`} size="sm" rows={2} maxLength={1000} label="Coverage summary (optional)" value={row.coverageSummary} onChange={(e) => update(i, "coverageSummary", e.target.value)} />
              </CCol>
            </CRow>
          </div>
        ))}
        {rows.length < 5 ? (
          <CButton size="sm" color="secondary" variant="outline" className="mb-2" onClick={() => setRows([...rows, emptyQuote()])}>
            Add another quote
          </CButton>
        ) : null}
        <CFormTextarea id="quote-internal-note" rows={2} maxLength={500} label="Internal note (staff only, optional)" value={note} onChange={(e) => setNote(e.target.value)} />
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
        <CButton color="primary" disabled={busy} onClick={submit}>
          {busy ? "Sharing…" : "Share with the owner"}
        </CButton>
      </CModalFooter>
    </CModal>
  );
};

export default QuoteForm;
