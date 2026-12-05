import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  acceptInsuranceQuote,
  createInsuranceDraft,
  getInsuranceApplication,
  listDocumentRequirements,
  submitInsuranceApplication,
  updateInsuranceDraft,
  withdrawInsuranceApplication,
} from "../../utils/Functions/PetServices/ownerPetServicesApi";
import {
  buildPlanPreferences,
  canAcceptQuote,
  canEditApplication,
  canWithdrawApplication,
  consentTextFor,
  isClosedApplication,
  isQuoteValid,
} from "../../utils/Functions/PetServices/ownerJourneyRules";
import { acceptedQuote, formatMoney } from "../../utils/Functions/PetServices/petServicesRules";
import { DocumentChecklist } from "./DocumentChecklist";
import { StatusBadge } from "./StatusBadge";

const PROCESS = "INSURANCE_APPLICATION";

const STATUS_NOTES = {
  SUBMITTED: "Submitted. An agent will pick it up soon.",
  UNDER_REVIEW: "An agent is reviewing your application.",
  PAYMENT_PENDING: "You accepted a quote. Your agent will contact you to collect the premium (paid offline).",
  PAID: "Premium received. Your agent is sending the application to the insurer.",
  SENT_TO_INSURER: "With the insurer. Your policy will appear here once it's issued.",
  POLICY_ISSUED: "Your policy has been issued.",
  REJECTED: "This application was not approved.",
  WITHDRAWN: "You withdrew this application.",
};

const toForm = (preferences) => ({ coverageType: preferences?.coverageType || "", sumInsured: preferences?.sumInsured ?? "", notes: preferences?.notes || "" });

/**
 * The pet's insurance application. `applicationId` from the journey (null = none yet; `canStart` when the journey
 * offers START_INSURANCE_APPLICATION). Changes are saved to the draft as they happen; submit needs every required
 * document, a registration certificate on file and the consent.
 */
export const InsurancePanel = ({ petId, applicationId, canStart, onChanged, registrationDocumentPaths = [] }) => {
  const [state, setState] = useState(null); // { record, checklist, readyToSubmit, consentVersion }
  const [requirements, setRequirements] = useState(null);
  const [plan, setPlan] = useState(toForm(null));
  const [consented, setConsented] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!applicationId) {
      setState(null);
      return;
    }
    try {
      const loaded = await getInsuranceApplication(applicationId);
      setState(loaded);
      setPlan(toForm(loaded.record?.planPreferences));
    } catch (err) {
      setError(err.message);
    }
  }, [applicationId]);

  useEffect(() => {
    load();
  }, [load]);

  const application = state?.record || null;
  const editable = canEditApplication(application);

  useEffect(() => {
    if (!editable || requirements) return;
    listDocumentRequirements(PROCESS)
      .then(setRequirements)
      .catch((err) => setError(err.message));
  }, [editable, requirements]);

  const run = async (key, work) => {
    setBusy(key);
    setError("");
    try {
      return await work();
    } catch (err) {
      setError(err.errors?.length ? err.errors.map((x) => x.message).join(" ") : err.message);
      return null;
    } finally {
      setBusy("");
    }
  };

  const start = () =>
    run("start", async () => {
      await createInsuranceDraft(petId);
      toast.success("Application started. Add the documents below.");
      await onChanged(); // the journey now points at the draft
    });

  const saveDocuments = (documents) =>
    run("documents", async () => {
      const saved = await updateInsuranceDraft(application.uid, { documents });
      setState((s) => ({ ...s, ...saved }));
    });

  const savePlan = () => {
    const built = buildPlanPreferences(plan);
    if (built.error) {
      setError(built.error);
      return;
    }
    run("plan", async () => {
      const saved = await updateInsuranceDraft(application.uid, { planPreferences: built.value });
      setState((s) => ({ ...s, ...saved }));
      toast.success("Preferences saved.");
    });
  };

  const submit = () =>
    run("submit", async () => {
      await submitInsuranceApplication(application.uid, state.consentVersion);
      toast.success("Application submitted. An agent will review it.");
      setConsented(false);
      await load();
      await onChanged();
    });

  const accept = (quote) => {
    if (!window.confirm(`Accept ${quote.planName} by ${quote.insurerName} for ${formatMoney(quote.premium)}?`)) return;
    run(`quote-${quote.quoteId}`, async () => {
      await acceptInsuranceQuote(application.uid, quote.quoteId);
      toast.success("Quote accepted. Your agent will contact you for the premium.");
      await load();
      await onChanged();
    });
  };

  const withdraw = () => {
    const reason = window.prompt("Withdraw this application? You can tell us why (optional):", "");
    if (reason === null) return;
    run("withdraw", async () => {
      await withdrawInsuranceApplication(application.uid, reason);
      toast.success("Application withdrawn.");
      await load();
      await onChanged();
    });
  };

  if (!applicationId || (application && isClosedApplication(application) && canStart)) {
    return (
      <div className="pf-card">
        <h3 className="pf-address-title">Pet insurance</h3>
        {application ? (
          <p className="pf-hint">
            Your last application: <StatusBadge status={application.status} />
            {application.decisionReason ? ` — ${application.decisionReason}` : ""}
          </p>
        ) : null}
        {canStart ? (
          <>
            <p className="pf-hint">Apply online: upload the documents, choose what cover you'd like, and a Milo agent gets quotes from insurers for you.</p>
            <div className="pf-actions">
              <button type="button" className="pf-btn primary" disabled={Boolean(busy)} onClick={start}>
                {busy === "start" ? "Starting…" : "Start application"}
              </button>
            </div>
          </>
        ) : (
          <p className="pf-hint">You can apply once your pet's registration certificate is uploaded.</p>
        )}
        {error ? <p className="pf-error">{error}</p> : null}
      </div>
    );
  }

  if (!application) return <div className="pf-card pf-hint">{error || "Loading your application…"}</div>;

  const consentText = consentTextFor(state.consentVersion);
  const quotes = application.quotes || [];
  const chosen = acceptedQuote(application);

  return (
    <div className="pf-card">
      <div className="pf-section-head">
        <h3 className="pf-address-title">Pet insurance application</h3>
        <StatusBadge status={application.status} />
      </div>
      {STATUS_NOTES[application.status] ? <p className="pf-hint">{STATUS_NOTES[application.status]}</p> : null}
      {application.decisionReason && ["DOCUMENTS_REQUESTED", "REJECTED"].includes(application.status) ? (
        <p className={`pc-alert${application.status === "REJECTED" ? " bad" : ""}`}>From your agent: {application.decisionReason}</p>
      ) : null}

      {editable ? (
        <>
          <h4 className="pf-subhead">Documents</h4>
          <p className="pf-hint">Your pet's registration certificate is attached automatically once it's on file.</p>
          {requirements === null ? (
            <p className="pf-hint">Loading…</p>
          ) : (
            <DocumentChecklist requirements={requirements} documents={application.documents} onChange={saveDocuments} process={PROCESS} petId={petId} disabled={busy === "documents"} onError={setError} lockedPaths={registrationDocumentPaths} />
          )}

          <h4 className="pf-subhead">Cover you'd like (optional)</h4>
          <div className="pf-grid" style={{ marginTop: 8 }}>
            <label className="pf-field" htmlFor="plan-type">
              <span>Type of cover</span>
              <input id="plan-type" maxLength={60} value={plan.coverageType} onChange={(e) => setPlan((p) => ({ ...p, coverageType: e.target.value }))} placeholder="e.g. Accident & illness" />
            </label>
            <label className="pf-field" htmlFor="plan-sum">
              <span>Cover amount (₹)</span>
              <input id="plan-sum" type="number" min="1" value={plan.sumInsured} onChange={(e) => setPlan((p) => ({ ...p, sumInsured: e.target.value }))} />
            </label>
            <label className="pf-field wide" htmlFor="plan-notes">
              <span>Anything the agent should know</span>
              <textarea id="plan-notes" rows={2} maxLength={1000} value={plan.notes} onChange={(e) => setPlan((p) => ({ ...p, notes: e.target.value }))} />
            </label>
          </div>
          <div className="pf-actions">
            <button type="button" className="pf-btn ghost" disabled={Boolean(busy)} onClick={savePlan}>
              {busy === "plan" ? "Saving…" : "Save preferences"}
            </button>
          </div>

          <div className="pc-consent">
            <strong>Before you submit</strong>
            {consentText ? (
              <>
                <ul>
                  {consentText.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <label htmlFor="ins-consent">
                  <input id="ins-consent" type="checkbox" checked={consented} onChange={(e) => setConsented(e.target.checked)} />I agree
                </label>
              </>
            ) : (
              <p className="pc-alert">The terms have changed. Reload the page to see the latest version before submitting.</p>
            )}
          </div>
          {!state.readyToSubmit ? <p className="pf-hint">Upload every required document (*) to submit. Replace any rejected file.</p> : null}
          <div className="pf-actions">
            <button type="button" className="pf-btn primary" disabled={Boolean(busy) || !state.readyToSubmit || !consented || !consentText} onClick={submit}>
              {busy === "submit" ? "Submitting…" : application.status === "DOCUMENTS_REQUESTED" ? "Resubmit" : "Submit application"}
            </button>
          </div>
        </>
      ) : null}

      {quotes.length && ["QUOTE_SHARED", "PAYMENT_PENDING"].includes(application.status) ? (
        <>
          <h4 className="pf-subhead">{application.status === "QUOTE_SHARED" ? "Choose a quote" : "Your quote"}</h4>
          {(application.status === "PAYMENT_PENDING" && chosen ? [chosen] : quotes).map((q) => {
            const valid = isQuoteValid(q);
            return (
              <div key={q.quoteId} className="pc-quote">
                <div className="pc-doc-head">
                  <h4>
                    {q.planName} · {q.insurerName}
                  </h4>
                  <strong>{formatMoney(q.premium)}</strong>
                </div>
                <div className="pc-row">
                  <span>Cover</span>
                  <span>{typeof q.sumInsured === "number" ? `${q.sumInsured.toLocaleString()} ${q.premium?.currency || ""}` : "—"}</span>
                </div>
                <div className="pc-row">
                  <span>Valid until</span>
                  <span>{new Date(Number(q.validUntil)).toLocaleDateString()}</span>
                </div>
                {q.coverageSummary ? <p className="pf-hint">{q.coverageSummary}</p> : null}
                {canAcceptQuote(application) ? (
                  valid ? (
                    <div className="pf-actions">
                      <button type="button" className="pf-btn primary" disabled={Boolean(busy)} onClick={() => accept(q)}>
                        {busy === `quote-${q.quoteId}` ? "Accepting…" : "Accept this quote"}
                      </button>
                    </div>
                  ) : (
                    <p className="pf-hint">Expired. Your agent will share a fresh quote.</p>
                  )
                ) : null}
              </div>
            );
          })}
        </>
      ) : null}

      {error ? (
        <p className="pf-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      ) : null}
      {canWithdrawApplication(application) ? (
        <div className="pf-actions">
          <button type="button" className="pf-btn danger" disabled={Boolean(busy)} onClick={withdraw}>
            {busy === "withdraw" ? "Withdrawing…" : "Withdraw application"}
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default InsurancePanel;
