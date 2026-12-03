import React, { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { CAlert, CButton, CCard, CCardBody, CCardHeader, CCol, CContainer, CRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import StatusBadge from "./components/StatusBadge";
import StatusTimeline from "./components/StatusTimeline";
import DocumentList from "./components/DocumentList";
import ConfirmWithReason from "./components/ConfirmWithReason";
import ClaimBar from "./components/ClaimBar";
import useDocumentTypeLabels from "./components/useDocumentTypeLabels";
import { ENTITY_TYPES, getPetRegistration, reviewPetRegistration } from "../../../utils/Functions/PetServices/petServicesApi";
import { REGISTRATION_OPEN_STATUSES, buildDocumentReviews, formatDateTime, registrationActions } from "../../../utils/Functions/PetServices/petServicesRules";

const DECISIONS = {
  VERIFIED: { label: "Verify certificate", color: "success", requireReason: false, description: "The owner can then apply for insurance. Documents you didn't reject are marked accepted." },
  REJECTED: { label: "Reject certificate", color: "danger", requireReason: true, description: "The owner sees the reason and can correct and resubmit." },
  REVOKED: { label: "Revoke verification", color: "dark", requireReason: true, description: "Admins only. The certificate stops counting as the pet's registration." },
};

const Field = ({ label, children }) => (
  <div className="mb-2">
    <div className="small text-medium-emphasis">{label}</div>
    <div>{children || "—"}</div>
  </div>
);

/** /dashboard/pet-services/registration?uid= — review one municipal registration certificate. */
const RegistrationDetail = () => {
  const session = useOutletContext();
  const [params] = useSearchParams();
  const uid = params.get("uid");
  const labels = useDocumentTypeLabels();
  const [data, setData] = useState(null); // { record, canOpenDocuments } | { error }
  const [choices, setChoices] = useState({});
  const [decision, setDecision] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await getPetRegistration(uid));
    } catch (err) {
      setData({ error: err.message });
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <div className="d-flex justify-content-center py-5">
        <FadeLoader color="#00a3da" />
      </div>
    );
  }
  if (data.error) {
    return (
      <CContainer fluid className="py-3">
        <CAlert color="danger">{data.error}</CAlert>
        <Link to="/dashboard/pet-services/queue">Back to the queue</Link>
      </CContainer>
    );
  }

  const reg = data.record;
  const actions = registrationActions(reg, session?.userName, session?.role);
  const reviewing = actions.includes("VERIFIED");

  const decide = async ({ reason, note }) => {
    const reviews = buildDocumentReviews(choices);
    if (reviews.error) throw new Error(reviews.error);
    await reviewPetRegistration(reg.uid, { status: decision, reason, note, documentReviews: reviews.reviews });
    toast.success(decision === "VERIFIED" ? "Certificate verified." : decision === "REJECTED" ? "Certificate rejected." : "Verification revoked.");
    setDecision(null);
    setChoices({});
    await load();
  };

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <Link className="small" to="/dashboard/pet-services/queue?tab=registrations">
            ← Work queue
          </Link>
          <h4 className="mb-0">
            Registration certificate · {reg.petName || reg.petId} <StatusBadge status={reg.status} />
          </h4>
        </div>
        <div className="d-flex gap-2" role="toolbar" aria-label="Certificate actions">
          {actions.map((a) => (
            <CButton key={a} color={DECISIONS[a].color} onClick={() => setDecision(a)}>
              {DECISIONS[a].label}
            </CButton>
          ))}
        </div>
      </div>

      <ClaimBar record={reg} entityType={ENTITY_TYPES.REGISTRATION} openStatuses={REGISTRATION_OPEN_STATUSES} session={session} onChanged={load} />

      {(reg.flags || []).includes("DUPLICATE_REGISTRATION_NUMBER") ? (
        <CAlert color="danger">Another pet's current registration uses the same number. Check the certificate carefully before verifying.</CAlert>
      ) : null}
      {reg.decisionReason ? <CAlert color="secondary">Last decision: {reg.decisionReason}</CAlert> : null}

      <CRow className="g-3">
        <CCol lg={5}>
          <CCard className="mb-3">
            <CCardHeader>Certificate</CCardHeader>
            <CCardBody>
              <Field label="Pet">
                {reg.petName || "—"} <span className="small text-medium-emphasis">({reg.petId})</span>
              </Field>
              <Field label="Owner">{reg.userName}</Field>
              <Field label="How it was obtained">
                {reg.source === "VIA_APPOINTMENT" ? `Through an appointment${reg.appointmentId ? ` (${reg.appointmentId})` : ""}` : "Obtained by the owner"}
              </Field>
              <Field label="Issued by">{reg.corporationName}</Field>
              <Field label="Registration number">{reg.registrationNumber}</Field>
              <Field label="Issue date">{reg.issueDate}</Field>
              <Field label="Expiry date">{reg.expiryDate || "No expiry"}</Field>
              <Field label="Submitted">{formatDateTime(reg.createdAt)}</Field>
            </CCardBody>
          </CCard>
        </CCol>
        <CCol lg={7}>
          <CCard className="mb-3">
            <CCardHeader>Documents</CCardHeader>
            <CCardBody>
              <DocumentList
                documents={reg.documents}
                entityType={ENTITY_TYPES.REGISTRATION}
                uid={reg.uid}
                canOpen={data.canOpenDocuments}
                labels={labels}
                reviewable={reviewing}
                choices={choices}
                onChoicesChange={setChoices}
              />
            </CCardBody>
          </CCard>
          <CCard>
            <CCardHeader>History</CCardHeader>
            <CCardBody>
              <StatusTimeline history={reg.statusHistory} />
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>

      <ConfirmWithReason
        visible={Boolean(decision)}
        title={decision ? DECISIONS[decision].label : ""}
        description={decision ? DECISIONS[decision].description : ""}
        confirmLabel={decision ? DECISIONS[decision].label : ""}
        confirmColor={decision ? DECISIONS[decision].color : "primary"}
        requireReason={decision ? DECISIONS[decision].requireReason : false}
        onConfirm={decide}
        onClose={() => setDecision(null)}
      />
    </CContainer>
  );
};

export default RegistrationDetail;
