import React, { useState } from "react";
import { CAlert, CButton } from "@coreui/react";
import { toast } from "react-toastify";
import { claimWorkItem, releaseWorkItem } from "../../../../utils/Functions/PetServices/petServicesApi";
import { canClaim, canRelease } from "../../../../utils/Functions/PetServices/petServicesRules";

/** Who holds a queue item + Claim / Release. onChanged() reloads the record. */
const ClaimBar = ({ record, entityType, openStatuses, session, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const me = session?.userName;
  if (!record || !openStatuses.includes(record.status)) return null;

  const act = async (work, message) => {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const mine = record.assignedTo && record.assignedTo === me;
  return (
    <CAlert color={mine ? "success" : record.assignedTo ? "secondary" : "warning"} className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
      <span className="small">
        {mine ? "You are working on this item." : record.assignedTo ? `Claimed by ${record.assignedTo}.` : "Not claimed yet. Claim it to open documents and make decisions."}
        {session?.isAdmin && !mine ? " As an admin you can act without claiming." : ""}
      </span>
      <span className="d-flex gap-2">
        {canClaim(record, openStatuses) ? (
          <CButton size="sm" color="primary" disabled={busy} onClick={() => act(() => claimWorkItem(entityType, record.uid), "Claimed.")}>
            Claim
          </CButton>
        ) : null}
        {canRelease(record, me, session?.role) ? (
          <CButton size="sm" color="secondary" variant="outline" disabled={busy} onClick={() => act(() => releaseWorkItem(entityType, record.uid), "Released to the queue.")}>
            Release
          </CButton>
        ) : null}
      </span>
    </CAlert>
  );
};

export default ClaimBar;
