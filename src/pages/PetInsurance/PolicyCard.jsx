import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { getInsurancePolicy } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { formatMoney } from "../../utils/Functions/PetServices/petServicesRules";
import { openPrivateDocument } from "./DocumentChecklist";
import { StatusBadge } from "./StatusBadge";

/** The pet's policy with its documents (opened through signed links scoped to the policy record). */
export const PolicyCard = ({ policyId }) => {
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!policyId) return;
    getInsurancePolicy(policyId)
      .then(setPolicy)
      .catch((err) => setError(err.message));
  }, [policyId]);

  if (!policyId) return null;
  if (!policy) return <div className="pf-card pf-hint">{error || "Loading your policy…"}</div>;

  const open = async (doc) => {
    try {
      await openPrivateDocument(doc.storagePath, "INSURANCE_POLICY", policy.uid);
    } catch (err) {
      toast.error(err.message || "We couldn't open this document.");
    }
  };

  return (
    <div className="pf-card">
      <div className="pf-section-head">
        <h3 className="pf-address-title">
          {policy.planName} · {policy.insurerName}
        </h3>
        <StatusBadge status={policy.status} />
      </div>
      <div className="pc-row">
        <span>Policy number</span>
        <span>{policy.policyNumber}</span>
      </div>
      <div className="pc-row">
        <span>Cover period</span>
        <span>
          {policy.startDate} to {policy.endDate}
        </span>
      </div>
      <div className="pc-row">
        <span>Cover amount</span>
        <span>{typeof policy.sumInsured === "number" ? `${policy.sumInsured.toLocaleString()} ${policy.premium?.currency || ""}` : "—"}</span>
      </div>
      <div className="pc-row">
        <span>Premium</span>
        <span>{formatMoney(policy.premium)}</span>
      </div>
      {(policy.documents || []).map((doc, i) => (
        <div key={doc.storagePath} className="pc-file">
          <span>Policy document {policy.documents.length > 1 ? i + 1 : ""}</span>
          <button type="button" className="pf-link" onClick={() => open(doc)}>
            Open
          </button>
        </div>
      ))}
    </div>
  );
};

export default PolicyCard;
