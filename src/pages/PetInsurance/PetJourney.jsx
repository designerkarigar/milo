import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { StyledCover } from "./styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { getPetJourney, getPetRegistration, listPetAppointments } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { certificateMode, certificateSource, insuranceStage, nextActionInfo, primaryNextAction, registrationStage } from "../../utils/Functions/PetServices/ownerJourneyRules";
import { AppointmentCard } from "./AppointmentCard";
import { StatusBadge } from "./StatusBadge";
import { BookAppointmentPanel } from "./BookAppointmentPanel";
import { CertificatePanel } from "./CertificatePanel";
import { InsurancePanel } from "./InsurancePanel";
import { PolicyCard } from "./PolicyCard";
import { JourneyTimeline } from "./JourneyTimeline";

const PANELS = ["book", "certificate", "insurance", "policy"];

/** /pet-insurance/:petId — one pet's registration + insurance journey, driven by the server's nextActions. */
export const PetJourney = () => {
  const currentUser = useRequireLogin();
  const { petId } = useParams();
  const [params, setParams] = useSearchParams();
  const [journey, setJourney] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [appointment, setAppointment] = useState(null);
  const [error, setError] = useState("");
  const panel = PANELS.includes(params.get("step")) ? params.get("step") : null;
  const panelRef = useRef(null);

  // `silent`: refresh after an action — keep the page on screen and swap in the new journey.
  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setJourney(null);
      setError("");
      try {
        const next = await getPetJourney(petId);
        const [reg, appointments] = await Promise.all([
          next.registration?.registrationId ? getPetRegistration(next.registration.registrationId).catch(() => null) : null,
          next.registration?.appointmentId ? listPetAppointments(petId).catch(() => []) : [],
        ]);
        setRegistration(reg);
        setAppointment((appointments || []).find((a) => a.uid === next.registration.appointmentId) || null);
        setJourney(next);
      } catch (err) {
        setError(err.message);
      }
    },
    [petId]
  );

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const openPanel = (name) => setParams(name ? { step: name } : {}, { replace: true });
  const done = async () => {
    openPanel(null);
    await load({ silent: true });
  };

  useEffect(() => {
    if (panel && journey && panelRef.current?.scrollIntoView) panelRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [panel, journey]);

  const reg = journey?.registration;
  const ins = journey?.insurance;
  const next = primaryNextAction(journey);
  const nextInfo = next ? nextActionInfo(next) : null;
  const actions = journey?.nextActions || [];
  const canBook = actions.includes("BOOK_REGISTRATION_APPOINTMENT");
  const canUploadCertificate = actions.some((a) => ["UPLOAD_CERTIFICATE", "FIX_CERTIFICATE", "RENEW_REGISTRATION"].includes(a));
  const insuranceAction = actions.find((a) => nextActionInfo(a).panel === "insurance");

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>{journey?.petName || "Registration & insurance"}</h1>
            <p>Municipal registration and pet insurance, step by step.</p>
          </div>
        </div>
        <StyledCover className="pf-content">
          <Link to="/pet-insurance" className="pf-link">
            ← All pets
          </Link>
          {error ? (
            <p className="pc-alert bad" role="alert">
              {error}{" "}
              <button type="button" className="pf-link" onClick={() => load()}>
                Try again
              </button>
            </p>
          ) : null}
          {!journey && !error ? <div className="pf-empty">Loading…</div> : null}

          {journey ? (
            <>
              {nextInfo ? (
                <div className="pc-next" style={{ marginTop: 14 }}>
                  <span>Next: {nextInfo.label}</span>
                  {nextInfo.panel && panel !== nextInfo.panel ? (
                    <button type="button" className="pf-btn primary" onClick={() => openPanel(nextInfo.panel)}>
                      Continue
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="pc-steps">
                <div className="pc-step">
                  <h3>1. Municipal registration</h3>
                  <span className={`pc-badge ${registrationStage(reg.stage).tone}`}>{registrationStage(reg.stage).label}</span>
                  {registration ? (
                    <>
                      <div className="pc-row">
                        <span>Certificate</span>
                        <StatusBadge status={registration.status} />
                      </div>
                      <div className="pc-row">
                        <span>Number</span>
                        <span>{registration.registrationNumber}</span>
                      </div>
                      <div className="pc-row">
                        <span>Issued by</span>
                        <span>{registration.corporationName}</span>
                      </div>
                      {registration.expiryDate ? (
                        <div className="pc-row">
                          <span>Valid until</span>
                          <span>{registration.expiryDate}</span>
                        </div>
                      ) : null}
                      {registration.status === "REJECTED" && registration.decisionReason ? <p className="pc-alert bad">{registration.decisionReason}</p> : null}
                    </>
                  ) : null}
                  <div className="pf-actions" style={{ flexWrap: "wrap" }}>
                    {canBook ? (
                      <button type="button" className="pf-btn ghost" onClick={() => openPanel("book")}>
                        Book appointment
                      </button>
                    ) : null}
                    {canUploadCertificate ? (
                      <button type="button" className="pf-btn ghost" onClick={() => openPanel("certificate")}>
                        {reg.stage === "CERTIFICATE_REJECTED" ? "Fix certificate" : reg.stage === "REGISTRATION_EXPIRED" ? "Upload renewal" : canBook ? "I already have one" : "Upload certificate"}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="pc-step">
                  <h3>2. Pet insurance</h3>
                  <span className={`pc-badge ${insuranceStage(ins.stage).tone}`}>{insuranceStage(ins.stage).label}</span>
                  <p className="pf-hint">
                    {insuranceAction ? nextActionInfo(insuranceAction).label : ins.stage === "NOT_STARTED" ? "Available once the registration certificate is uploaded." : ""}
                  </p>
                  {insuranceAction || ins.applicationId ? (
                    <div className="pf-actions">
                      <button type="button" className="pf-btn ghost" onClick={() => openPanel(ins.stage === "POLICY_ACTIVE" ? "policy" : "insurance")}>
                        {ins.stage === "POLICY_ACTIVE" ? "View policy" : "Open application"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {appointment ? (
                <div className="pc-steps" style={{ gridTemplateColumns: "1fr" }}>
                  <AppointmentCard appointment={appointment} onChanged={() => load({ silent: true })} />
                </div>
              ) : null}

              <div ref={panelRef}>
                {panel === "book" && canBook ? <BookAppointmentPanel petId={petId} onBooked={done} onCancel={() => openPanel(null)} /> : null}
                {panel === "certificate" && canUploadCertificate ? (
                  <CertificatePanel
                    key={reg.registrationId || "new"}
                    petId={petId}
                    mode={certificateMode(journey)}
                    source={certificateSource(journey)}
                    registration={registration}
                    onSaved={done}
                    onCancel={() => openPanel(null)}
                  />
                ) : null}
                {panel === "insurance" ? (
                  <InsurancePanel petId={petId} applicationId={ins.applicationId} canStart={actions.includes("START_INSURANCE_APPLICATION")}
                    onChanged={() => load({ silent: true })}
                    registrationDocumentPaths={(registration?.documents || []).map((d) => d.storagePath)}
                  />
                ) : null}
                {panel === "policy" ? <PolicyCard policyId={ins.policyId} /> : null}
              </div>

              {journey.timeline?.length ? (
                <section className="pf-section">
                  <h2 className="pf-subhead">History</h2>
                  <JourneyTimeline timeline={journey.timeline} />
                </section>
              ) : null}
            </>
          ) : null}
        </StyledCover>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default PetJourney;
