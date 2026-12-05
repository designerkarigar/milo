import React, { useState } from "react";
import { CButton } from "@coreui/react";
import { toast } from "react-toastify";
import {
  ADMIN_RECORD_TYPES,
  asksReasonOnUnverify,
  isRecordVerified,
  removeRecord,
  setRecordVerified,
  verifiedPatch,
} from "../../../utils/Functions/Admin/adminRecordActions";

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Verify / Unverify / Delete buttons for one admin list row (config: ADMIN_RECORD_TYPES).
 * Nothing reloads: `onChanged(patch)` receives the fields an (un)verify changed, `onRemoved()` fires after a delete,
 * so the list updates the row in place. Clicks don't reach the row (which opens the detail page).
 */
const RecordActions = ({ type, row, name, onChanged, onRemoved }) => {
  const [busy, setBusy] = useState("");
  const config = ADMIN_RECORD_TYPES[type];
  if (!config || !row?.uid) return null;

  const verified = isRecordVerified(type, row);
  const label = name || `this ${config.noun}`;

  const toggleVerified = async () => {
    let reason = "";
    if (verified) {
      if (asksReasonOnUnverify(type)) {
        const answer = window.prompt(`Reason for removing verification of "${label}" (sent to the owner, optional):`, "");
        if (answer === null) return;
        reason = answer;
      } else if (!window.confirm(`Unverify "${label}"? It moves back to Pending Review and is hidden from the public.`)) {
        return;
      }
    }
    setBusy("verify");
    try {
      await setRecordVerified(type, row.uid, !verified, reason);
      toast.success(verified ? `${capitalise(config.noun)} unverified.` : `${capitalise(config.noun)} verified.`);
      onChanged?.(verifiedPatch(type, !verified));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    const consequence = config.places
      ? "This can't be undone."
      : "It disappears from the app, and its upcoming bookings are cancelled (customers are notified).";
    if (!window.confirm(`Delete ${config.noun} "${label}"? ${consequence}`)) return;
    setBusy("delete");
    let removed = false;
    try {
      await removeRecord(type, row.uid);
      toast.success(`${capitalise(config.noun)} deleted.`);
      removed = true;
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
    if (removed) onRemoved?.();
  };

  // Keep clicks and Enter/Space on the buttons from also opening the row.
  const stop = (e) => e.stopPropagation();
  return (
    <span className="d-inline-flex gap-1 text-nowrap" onClick={stop} onKeyDown={stop} role="group" aria-label={`Actions for ${label}`}>
      <CButton
        size="sm"
        variant="outline"
        color={verified ? "warning" : "success"}
        disabled={Boolean(busy)}
        aria-label={`${verified ? "Unverify" : "Verify"} ${label}`}
        onClick={toggleVerified}
      >
        {busy === "verify" ? "Saving…" : verified ? "Unverify" : "Verify"}
      </CButton>
      <CButton size="sm" variant="outline" color="danger" disabled={Boolean(busy)} aria-label={`Delete ${label}`} onClick={remove}>
        {busy === "delete" ? "Deleting…" : "Delete"}
      </CButton>
    </span>
  );
};

export default RecordActions;
