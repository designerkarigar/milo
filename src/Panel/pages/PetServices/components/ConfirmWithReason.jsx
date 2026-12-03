import React, { useEffect, useState } from "react";
import { CButton, CFormTextarea, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle } from "@coreui/react";

/**
 * Confirmation for a decision. `requireReason`: the reason is mandatory and shown to the owner. `allowNote`: optional
 * staff-only note. `children` adds extra fields (e.g. insurer reference). onConfirm({ reason, note }) may throw to keep
 * the dialog open.
 */
const ConfirmWithReason = ({ visible, title, description, confirmLabel = "Confirm", confirmColor = "primary", requireReason = false, allowNote = true, reasonLabel, children, onConfirm, onClose }) => {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (visible) {
      setReason("");
      setNote("");
      setError("");
    }
  }, [visible]);

  const submit = async () => {
    if (requireReason && !reason.trim()) {
      setError("A reason is required. The owner will see it.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onConfirm({ reason: reason.trim(), note: note.trim() });
    } catch (err) {
      setError(err.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <CModal visible={visible} onClose={busy ? undefined : onClose} alignment="center">
      <CModalHeader>
        <CModalTitle>{title}</CModalTitle>
      </CModalHeader>
      <CModalBody>
        {description ? <p className="small">{description}</p> : null}
        {children}
        <CFormTextarea
          className="mb-2"
          id="decision-reason"
          label={reasonLabel || (requireReason ? "Reason (shown to the owner, required)" : "Message to the owner (optional)")}
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {allowNote ? <CFormTextarea id="decision-note" label="Internal note (staff only, optional)" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /> : null}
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
        <CButton color={confirmColor} disabled={busy} onClick={submit}>
          {busy ? "Saving…" : confirmLabel}
        </CButton>
      </CModalFooter>
    </CModal>
  );
};

export default ConfirmWithReason;
