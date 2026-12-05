import React, { useState } from "react";
import { CButton, CFormLabel, CFormTextarea, CModal, CModalBody, CModalFooter, CModalHeader } from "@coreui/react";
import { toast } from "react-toastify";
import { SUSPENSION_REASON_MAX, setUserSuspended, suspensionOutcomeMessage } from "../../../utils/Functions/Admin/userSuspensionApi";

/**
 * Suspend / Lift suspension for a member (PUT /admin/suspendUser), with a dialog that asks for the reason (shown to
 * the member) or confirms the lift. `suspended` undefined = state unknown (e.g. the reports queue): only "Suspend…"
 * is offered and the server says if the account is already suspended. Admin accounts can't be suspended, so nothing
 * renders for them. `onChanged(record)` runs after a successful change.
 */
const SuspendUserControl = ({ userName, displayName, suspended, isAdminAccount = false, size, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!userName || isAdminAccount) return null;

  const lifting = suspended === true;
  const who = displayName || userName;
  const close = () => {
    if (busy) return;
    setOpen(false);
    setReason("");
  };
  const submit = async () => {
    setBusy(true);
    try {
      const record = await setUserSuspended(userName, !lifting, reason);
      toast.success(suspensionOutcomeMessage(record));
      setOpen(false);
      setReason("");
      if (onChanged) onChanged(record);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const titleId = `suspend-title-${userName}`;

  return (
    <>
      <CButton size={size} color={lifting ? "success" : "danger"} variant={lifting ? undefined : "outline"} onClick={() => setOpen(true)}>
        {lifting ? "Lift suspension" : "Suspend…"}
      </CButton>
      <CModal visible={open} onClose={close} aria-labelledby={titleId}>
        <CModalHeader>
          <h5 id={titleId} className="mb-0">
            {lifting ? `Lift ${who}'s suspension` : `Suspend ${who}`}
          </h5>
        </CModalHeader>
        <CModalBody>
          {lifting ? (
            <p className="mb-0">They can sign in and use Milo again straight away.</p>
          ) : (
            <>
              <p>
                They're signed out on every device, can't sign in, and every request from the app is refused until you lift it. Their posts and
                listings stay as they are.
              </p>
              <CFormLabel htmlFor={`suspend-reason-${userName}`}>Reason (shown to them)</CFormLabel>
              <CFormTextarea
                id={`suspend-reason-${userName}`}
                rows={3}
                maxLength={SUSPENSION_REASON_MAX}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="small text-medium-emphasis text-end">
                {reason.length}/{SUSPENSION_REASON_MAX}
              </div>
            </>
          )}
        </CModalBody>
        <CModalFooter>
          <CButton color="secondary" variant="outline" disabled={busy} onClick={close}>
            Cancel
          </CButton>
          <CButton color={lifting ? "success" : "danger"} disabled={busy || (!lifting && !reason.trim())} onClick={submit}>
            {lifting ? "Lift suspension" : "Suspend account"}
          </CButton>
        </CModalFooter>
      </CModal>
    </>
  );
};

export default SuspendUserControl;
