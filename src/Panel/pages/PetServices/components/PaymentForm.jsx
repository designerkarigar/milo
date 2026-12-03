import React, { useEffect, useState } from "react";
import { CButton, CFormInput, CFormSelect, CFormTextarea, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle } from "@coreui/react";
import { PAYMENT_MODES, buildPayment, formatMoney } from "../../../../utils/Functions/PetServices/petServicesRules";

/** Record a premium collected offline. The amount is the accepted quote's premium and cannot be changed. */
const PaymentForm = ({ visible, quote, onSubmit, onClose }) => {
  const [form, setForm] = useState({ mode: "", reference: "", receivedAt: "", note: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setForm({ mode: "", reference: "", receivedAt: "", note: "" });
      setError("");
    }
  }, [visible]);

  const set = (key, value) => setForm({ ...form, [key]: value });

  const submit = async () => {
    const built = buildPayment(form, quote);
    if (built.error) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(built.body);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <CModal visible={visible} onClose={busy ? undefined : onClose} alignment="center">
      <CModalHeader>
        <CModalTitle>Record payment</CModalTitle>
      </CModalHeader>
      <CModalBody>
        {quote ? (
          <p className="small">
            Accepted quote: <strong>{quote.insurerName}</strong> · {quote.planName}
          </p>
        ) : null}
        <CFormInput id="payment-amount-received" className="mb-2" label="Amount received" value={formatMoney(quote?.premium)} disabled readOnly />
        <CFormSelect id="payment-paid-by" className="mb-2" label="Paid by" value={form.mode} onChange={(e) => set("mode", e.target.value)}>
          <option value="">Choose…</option>
          {PAYMENT_MODES.map((m) => (
            <option key={m} value={m}>
              {m.replace(/_/g, " ").toLowerCase()}
            </option>
          ))}
        </CFormSelect>
        <CFormInput id="payment-receipt-transaction-reference" className="mb-2" label="Receipt / transaction reference" maxLength={100} value={form.reference} onChange={(e) => set("reference", e.target.value)} />
        <CFormInput id="payment-received-at" className="mb-2" type="datetime-local" label="Received at (optional, default now)" value={form.receivedAt} onChange={(e) => set("receivedAt", e.target.value)} />
        <CFormTextarea id="payment-internal-note" rows={2} maxLength={500} label="Internal note (staff only, optional)" value={form.note} onChange={(e) => set("note", e.target.value)} />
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
        <CButton color="success" disabled={busy || !quote} onClick={submit}>
          {busy ? "Saving…" : "Record payment"}
        </CButton>
      </CModalFooter>
    </CModal>
  );
};

export default PaymentForm;
