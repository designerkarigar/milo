import React, { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { CAlert, CBadge, CButton, CCard, CCardBody, CCardHeader, CCol, CContainer, CFormInput, CRow, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import StatusBadge from "./components/StatusBadge";
import StatusTimeline from "./components/StatusTimeline";
import DocumentList from "./components/DocumentList";
import ConfirmWithReason from "./components/ConfirmWithReason";
import ClaimBar from "./components/ClaimBar";
import QuoteForm from "./components/QuoteForm";
import PaymentForm from "./components/PaymentForm";
import IssuePolicyForm from "./components/IssuePolicyForm";
import useDocumentTypeLabels from "./components/useDocumentTypeLabels";
import {
  ENTITY_TYPES,
  getInsuranceApplication,
  getCurrentPetRegistration,
  getInsurancePolicy,
  issueInsurancePolicy,
  recordInsurancePayment,
  shareInsuranceQuote,
  updateInsuranceApplicationStatus,
} from "../../../utils/Functions/PetServices/petServicesApi";
import {
  APPLICATION_MOVE_LABELS,
  APPLICATION_OPEN_STATUSES,
  MOVES_NEEDING_REASON,
  acceptedQuote,
  applicationActions,
  buildDocumentReviews,
  formatDateTime,
  formatMoney,
} from "../../../utils/Functions/PetServices/petServicesRules";

const MOVE_COLORS = { REJECTED: "danger", DOCUMENTS_REQUESTED: "warning", POLICY: "success", PAYMENT: "success" };
const MOVE_HELP = {
  UNDER_REVIEW: "The owner sees that their application is being reviewed.",
  DOCUMENTS_REQUESTED: "Mark files to replace with Reject + reason in the Documents section; the owner must replace those before resubmitting. Your reason tells them what else is needed.",
  REJECTED: "This closes the application. The owner sees the reason.",
  SENT_TO_INSURER: "Use after you have sent the paid application to the insurer.",
};

const Field = ({ label, children }) => (
  <div className="mb-2">
    <div className="small text-medium-emphasis">{label}</div>
    <div>{children || "—"}</div>
  </div>
);

/** Read-only view of an issued policy with its documents. */
const PolicyCard = ({ policyId, labels }) => {
  const [policy, setPolicy] = useState(null);
  useEffect(() => {
    getInsurancePolicy(policyId)
      .then(setPolicy)
      .catch((err) => setPolicy({ error: err.message }));
  }, [policyId]);
  if (!policy) return <p className="small text-medium-emphasis">Loading policy…</p>;
  if (policy.error) return <CAlert color="danger">{policy.error}</CAlert>;
  return (
    <>
      <CRow>
        <CCol md={6}>
          <Field label="Policy number">{policy.policyNumber}</Field>
          <Field label="Insurer · plan">
            {policy.insurerName} · {policy.planName}
          </Field>
          <Field label="Status">
            <StatusBadge status={policy.status} />
          </Field>
        </CCol>
        <CCol md={6}>
          <Field label="Cover">
            {policy.startDate} → {policy.endDate}
          </Field>
          <Field label="Premium · sum insured">
            {formatMoney(policy.premium)} · {Number(policy.sumInsured).toLocaleString()}
          </Field>
          <Field label="Issued">
            {formatDateTime(policy.issuedAt)} by {policy.issuedBy}
          </Field>
        </CCol>
      </CRow>
      <DocumentList documents={policy.documents} entityType={ENTITY_TYPES.POLICY} uid={policy.uid} canOpen labels={labels} />
    </>
  );
};

/** /dashboard/pet-services/application?uid= — work one insurance application from review to policy. */
const ApplicationDetail = () => {
  const session = useOutletContext();
  const [params] = useSearchParams();
  const uid = params.get("uid");
  const labels = useDocumentTypeLabels();
  const [data, setData] = useState(null); // { record, canOpenDocuments } | { error }
  const [registration, setRegistration] = useState(null);
  const [choices, setChoices] = useState({});
  const [move, setMove] = useState(null); // status move via ConfirmWithReason
  const [form, setForm] = useState(null); // QUOTE | PAYMENT | POLICY
  const [insurerReference, setInsurerReference] = useState("");

  const load = useCallback(async () => {
    try {
      const loaded = await getInsuranceApplication(uid);
      setData(loaded);
      setRegistration(await getCurrentPetRegistration(loaded.record?.petId).catch(() => null));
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
        <Link to="/dashboard/pet-services/queue?tab=applications">Back to the queue</Link>
      </CContainer>
    );
  }

  const app = data.record;
  const actions = applicationActions(app, session?.userName, session?.role);
  const quote = acceptedQuote(app);
  const registrationVerified = registration?.status === "VERIFIED";
  const reviewable = actions.includes("DOCUMENTS_REQUESTED") || actions.includes("UNDER_REVIEW");

  const done = async (message) => {
    toast.success(message);
    setMove(null);
    setForm(null);
    setChoices({});
    await load();
  };

  const open = (action) => {
    if (action === "QUOTE" || action === "PAYMENT" || action === "POLICY") setForm(action);
    else {
      setInsurerReference("");
      setMove(action);
    }
  };

  const confirmMove = async ({ reason, note }) => {
    const reviews = buildDocumentReviews(choices);
    if (reviews.error) throw new Error(reviews.error);
    await updateInsuranceApplicationStatus(app.uid, { status: move, reason, note, documentReviews: reviews.reviews, insurerReference: insurerReference.trim() || undefined });
    await done(`Application moved to ${APPLICATION_MOVE_LABELS[move].toLowerCase()}.`);
  };

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <Link className="small" to="/dashboard/pet-services/queue?tab=applications">
            ← Work queue
          </Link>
          <h4 className="mb-0">
            Insurance application · {app.petName || app.petId} <StatusBadge status={app.status} />
          </h4>
        </div>
        <div className="d-flex flex-wrap gap-2" role="toolbar" aria-label="Application actions">
          {actions.map((a) => (
            <CButton
              key={a}
              color={MOVE_COLORS[a] || "primary"}
              variant={a === "REJECTED" ? "outline" : undefined}
              disabled={a === "QUOTE" && !registrationVerified}
              title={a === "QUOTE" && !registrationVerified ? "Verify the pet's registration certificate first" : undefined}
              onClick={() => open(a)}
            >
              {a === "QUOTE" && app.status === "QUOTE_SHARED" ? "Revise quotes" : a === "QUOTE" && app.status === "PAYMENT_PENDING" ? "Share fresh quotes" : APPLICATION_MOVE_LABELS[a]}
            </CButton>
          ))}
        </div>
      </div>

      <ClaimBar record={app} entityType={ENTITY_TYPES.APPLICATION} openStatuses={APPLICATION_OPEN_STATUSES} session={session} onChanged={load} />

      {actions.includes("QUOTE") && !registrationVerified ? (
        <CAlert color="warning">
          Quotes can be shared only after the pet's registration certificate is verified
          {registration ? (
            <>
              {" "}
              (now <StatusBadge status={registration.status} />). <Link to={`/dashboard/pet-services/registration?uid=${encodeURIComponent(registration.uid)}`}>Open the certificate</Link>
            </>
          ) : (
            "."
          )}
        </CAlert>
      ) : null}
      {app.decisionReason ? <CAlert color="secondary">Last message to the owner: {app.decisionReason}</CAlert> : null}

      <CRow className="g-3">
        <CCol lg={5}>
          <CCard className="mb-3">
            <CCardHeader>Application</CCardHeader>
            <CCardBody>
              <Field label="Pet">
                {app.petName || "—"} <span className="small text-medium-emphasis">({app.petId})</span>
              </Field>
              <Field label="Owner">{app.userName}</Field>
              <Field label="Current registration certificate">
                {registration ? (
                  <Link to={`/dashboard/pet-services/registration?uid=${encodeURIComponent(registration.uid)}`}>
                    {registration.registrationNumber} <StatusBadge status={registration.status} />
                  </Link>
                ) : (
                  "Not on file"
                )}
              </Field>
              <Field label="Plan preferences">
                {app.planPreferences
                  ? [app.planPreferences.coverageType, app.planPreferences.sumInsured ? `sum insured ${Number(app.planPreferences.sumInsured).toLocaleString()}` : null, app.planPreferences.notes].filter(Boolean).join(" · ")
                  : null}
              </Field>
              <Field label="Submitted">{formatDateTime(app.submittedAt)}</Field>
              <Field label="Consent">{app.consent?.accepted ? `Accepted (${app.consent.version}) on ${formatDateTime(app.consent.acceptedAt)}` : null}</Field>
              {app.insurerReference ? <Field label="Insurer reference">{app.insurerReference}</Field> : null}
              {app.payment ? (
                <Field label="Payment">
                  {formatMoney({ amount: app.payment.amount, currency: app.payment.currency })} · {String(app.payment.mode).replace(/_/g, " ").toLowerCase()} · ref {app.payment.reference}
                  <div className="small text-medium-emphasis">
                    received {formatDateTime(app.payment.receivedAt)}, recorded by {app.payment.recordedBy}
                  </div>
                </Field>
              ) : null}
            </CCardBody>
          </CCard>

          {app.quotes?.length ? (
            <CCard className="mb-3">
              <CCardHeader>Quotes</CCardHeader>
              <CCardBody>
                <CTable small responsive className="mb-0">
                  <CTableHead>
                    <CTableRow>
                      <CTableHeaderCell>Insurer · plan</CTableHeaderCell>
                      <CTableHeaderCell>Premium</CTableHeaderCell>
                      <CTableHeaderCell>Sum insured</CTableHeaderCell>
                      <CTableHeaderCell>Valid until</CTableHeaderCell>
                    </CTableRow>
                  </CTableHead>
                  <CTableBody>
                    {app.quotes.map((q) => (
                      <CTableRow key={q.quoteId}>
                        <CTableDataCell>
                          {q.insurerName} · {q.planName}{" "}
                          {q.quoteId === app.acceptedQuoteId ? (
                            <CBadge color="success" className="ms-1">
                              Accepted
                            </CBadge>
                          ) : null}
                          {q.coverageSummary ? <div className="small text-medium-emphasis">{q.coverageSummary}</div> : null}
                        </CTableDataCell>
                        <CTableDataCell>{formatMoney(q.premium)}</CTableDataCell>
                        <CTableDataCell>{Number(q.sumInsured).toLocaleString()}</CTableDataCell>
                        <CTableDataCell className="small">{new Date(Number(q.validUntil)).toLocaleDateString()}</CTableDataCell>
                      </CTableRow>
                    ))}
                  </CTableBody>
                </CTable>
              </CCardBody>
            </CCard>
          ) : null}

          {app.policyId ? (
            <CCard className="mb-3">
              <CCardHeader>Policy</CCardHeader>
              <CCardBody>
                <PolicyCard policyId={app.policyId} labels={labels} />
              </CCardBody>
            </CCard>
          ) : null}
        </CCol>

        <CCol lg={7}>
          <CCard className="mb-3">
            <CCardHeader>Documents</CCardHeader>
            <CCardBody>
              {reviewable ? <p className="small text-medium-emphasis">Mark documents to accept or reject; decisions are saved with your next status move.</p> : null}
              <DocumentList
                documents={app.documents}
                entityType={ENTITY_TYPES.APPLICATION}
                uid={app.uid}
                canOpen={data.canOpenDocuments}
                labels={labels}
                reviewable={reviewable}
                choices={choices}
                onChoicesChange={setChoices}
              />
            </CCardBody>
          </CCard>
          <CCard>
            <CCardHeader>History</CCardHeader>
            <CCardBody>
              <StatusTimeline history={app.statusHistory} />
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>

      <ConfirmWithReason
        visible={Boolean(move)}
        title={move ? APPLICATION_MOVE_LABELS[move] : ""}
        description={move ? MOVE_HELP[move] : ""}
        confirmLabel={move ? APPLICATION_MOVE_LABELS[move] : ""}
        confirmColor={move ? MOVE_COLORS[move] || "primary" : "primary"}
        requireReason={MOVES_NEEDING_REASON.includes(move)}
        onConfirm={confirmMove}
        onClose={() => setMove(null)}
      >
        {move === "SENT_TO_INSURER" ? (
          <CFormInput id="application-insurer-reference" className="mb-2" label="Insurer reference (optional)" maxLength={100} value={insurerReference} onChange={(e) => setInsurerReference(e.target.value)} />
        ) : null}
      </ConfirmWithReason>

      <QuoteForm
        visible={form === "QUOTE"}
        existingQuotes={app.status === "QUOTE_SHARED" ? app.quotes : null}
        onSubmit={async (quotes, note) => {
          await shareInsuranceQuote(app.uid, quotes, note || undefined);
          await done("Quotes shared with the owner.");
        }}
        onClose={() => setForm(null)}
      />
      <PaymentForm
        visible={form === "PAYMENT"}
        quote={quote}
        onSubmit={async (payment) => {
          await recordInsurancePayment(app.uid, payment);
          await done("Payment recorded.");
        }}
        onClose={() => setForm(null)}
      />
      <IssuePolicyForm
        visible={form === "POLICY"}
        application={app}
        quote={quote}
        onIssue={async (policy, documents) => {
          await issueInsurancePolicy(app.uid, { ...policy, documents });
          await done("Policy issued. The owner has been notified.");
        }}
        onClose={() => setForm(null)}
      />
    </CContainer>
  );
};

export default ApplicationDetail;
