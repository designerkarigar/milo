import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledProfile } from "../Profile/styledComponent";
import { StyledCover } from "./styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { getPetJourney } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { insuranceStage, nextActionInfo, primaryNextAction, registrationStage } from "../../utils/Functions/PetServices/ownerJourneyRules";

const JOURNEY_CONCURRENCY = 3;

/** Loads each pet's journey a few at a time; a failed one is shown as unavailable, not as an error for all. */
const loadJourneys = async (pets, onOne) => {
  const queue = [...pets];
  const worker = async () => {
    while (queue.length) {
      const pet = queue.shift();
      try {
        onOne(pet.uid, await getPetJourney(pet.uid));
      } catch (err) {
        onOne(pet.uid, { error: err.message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(JOURNEY_CONCURRENCY, queue.length) }, worker));
};

/** /pet-insurance — every pet of the member with its registration + insurance progress. */
export const PetInsuranceHub = () => {
  const currentUser = useRequireLogin();
  const [pets, setPets] = useState(null);
  const [journeys, setJourneys] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!currentUser) return undefined;
    let active = true;
    getPets()
      .then((list) => {
        if (!active) return;
        const own = list.filter((p) => p?.uid);
        setPets(own);
        loadJourneys(own, (uid, journey) => active && setJourneys((j) => ({ ...j, [uid]: journey })));
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setPets([]);
      });
    return () => {
      active = false;
    };
  }, [currentUser]);

  return (
    <>
      <StyledProfile>
        <div className="pf-top">
          <Navbar />
          <div className="pf-banner">
            <h1>Registration & insurance</h1>
            <p>Register your pet with the municipality and get it insured, step by step.</p>
          </div>
        </div>
        <StyledCover className="pf-content">
          {error ? <p className="pc-alert bad">{error}</p> : null}
          {pets === null ? <div className="pf-empty">Loading…</div> : null}
          {pets && !pets.length && !error ? (
            <div className="pf-empty">
              Add your pet first.{" "}
              <Link to="/add-pet/capture" className="pf-link">
                Add a pet
              </Link>
            </div>
          ) : null}
          <div className="pc-pets">
            {(pets || []).map((pet) => {
              const journey = journeys[pet.uid];
              const next = journey && !journey.error ? primaryNextAction(journey) : null;
              return (
                <article key={pet.uid} className="pc-pet" aria-label={pet.name || "Pet"}>
                  <h3>{pet.name || "Unnamed pet"}</h3>
                  {!journey ? <span className="pc-muted">Loading…</span> : null}
                  {journey?.error ? <span className="pc-muted">Couldn't load: {journey.error}</span> : null}
                  {journey && !journey.error ? (
                    <>
                      <div className="pc-stages">
                        <span className={`pc-badge ${registrationStage(journey.registration.stage).tone}`}>{registrationStage(journey.registration.stage).label}</span>
                        <span className={`pc-badge ${insuranceStage(journey.insurance.stage).tone}`}>{insuranceStage(journey.insurance.stage).label}</span>
                      </div>
                      {next ? <span className="pc-muted">Next: {nextActionInfo(next).label}</span> : null}
                    </>
                  ) : null}
                  <Link to={`/pet-insurance/${encodeURIComponent(pet.uid)}`} className="pf-btn primary" style={{ textAlign: "center", textDecoration: "none" }}>
                    Open
                  </Link>
                </article>
              );
            })}
          </div>
        </StyledCover>
      </StyledProfile>
      <Footer />
    </>
  );
};

export default PetInsuranceHub;
