import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledMatchRequests } from "../Match-Making/matchRequestsStyled";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import {
  ADOPTION_STATUS,
  AdoptionUnavailableError,
  fetchPetSummary,
  listAdoptionRequests,
  updateAdoptionStatus,
} from "../../utils/Functions/Adoption/adoptionApi";
import { petPhotoUrl } from "./Adopt";
import { forEachWithConcurrency } from "../../utils/Functions/Others/forEachWithConcurrency";
import defaultAvatar from "../../images/Default_pfp.svg.png";

const TABS = [
  { key: "requested", label: "Requests I sent" },
  { key: "received", label: "Requests for my pets" },
];

const STATUS_LABEL = { PENDING: "Pending", ACCEPTED: "Accepted", REJECTED: "Declined", WITHDRAWN: "Withdrawn" };
// Reuse the match-request status colours (INITIATED = pending, CANCELED = red).
const STATUS_CLASS = { PENDING: "INITIATED", ACCEPTED: "ACCEPTED", REJECTED: "REJECTED", WITHDRAWN: "CANCELED" };

const dateText = (ms) => {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? new Date(n).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
};

/** /adoption-requests — adopter and owner views of adoption requests. */
export const AdoptionRequests = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get("tab") === "received" ? "received" : "requested");
  const [rows, setRows] = useState([]);
  const [pets, setPets] = useState({});
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState("");

  // `silent`: refresh after an action — keep the current list on screen instead of "Loading…".
  const load = useCallback(async (role, { silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const list = await listAdoptionRequests(role);
      setRows(list);
      setUnavailable(false);
      const ids = [...new Set(list.map((r) => r.petId).filter(Boolean))];
      await forEachWithConcurrency(ids, 4, async (id) => {
        const pet = await fetchPetSummary(id);
        setPets((prev) => ({ ...prev, [id]: pet }));
      });
    } catch (error) {
      setRows([]);
      if (error instanceof AdoptionUnavailableError) setUnavailable(true);
      else toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) load(tab);
  }, [currentUser, tab, load]);

  const act = async (row, status, done) => {
    setBusy(`${row.uid}:${status}`);
    try {
      await updateAdoptionStatus(row.uid, status);
      toast.success(done);
      await load(tab, { silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <StyledMatchRequests>
        <div className="mr-top">
          <Navbar />
          <div className="mr-banner">
            <h1>Adoption requests</h1>
            <p>Requests you've sent and requests for pets you've listed.</p>
          </div>
        </div>
        <div className="mr-content">
          <div className="mr-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`mr-tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
            <button type="button" className="mr-tab" onClick={() => navigate("/adopt")}>
              ← Browse pets
            </button>
          </div>
          {loading ? (
            <div className="mr-loading">Loading…</div>
          ) : unavailable ? (
            <div className="mr-empty">Adoption requests are coming soon — please check back.</div>
          ) : rows.length === 0 ? (
            <div className="mr-empty">{tab === "requested" ? "You haven't asked to adopt a pet yet." : "No one has asked to adopt your pets yet."}</div>
          ) : (
            rows.map((row) => {
              const pet = pets[row.petId];
              const isBusy = busy.startsWith(`${row.uid}:`);
              const pending = row.status === ADOPTION_STATUS.PENDING;
              return (
                <div className="mr-card" key={row.uid}>
                  <img className="mr-photo" src={petPhotoUrl(pet) || defaultAvatar} alt="" onError={(e) => { e.target.src = defaultAvatar; }} />
                  <div className="mr-body">
                    <h3 className="mr-title">{pet?.name || "A pet"}</h3>
                    <p className="mr-meta">{[pet?.breed, pet?.location?.city].filter(Boolean).join(" · ")}</p>
                    <p className="mr-meta">
                      {tab === "received" ? `From ${row.requestedBy}` : "Your request"}
                      {dateText(row.createdAt) ? ` · ${dateText(row.createdAt)}` : ""}
                    </p>
                    {row.message ? <p className="mr-meta">“{row.message}”</p> : null}
                    <span className={`mr-status ${STATUS_CLASS[row.status] || ""}`}>{STATUS_LABEL[row.status] || row.status}</span>
                  </div>
                  <div className="mr-actions">
                    {tab === "received" && pending ? (
                      <>
                        <button type="button" className="mr-btn primary" disabled={isBusy} onClick={() => act(row, ADOPTION_STATUS.ACCEPTED, "Request accepted. Contact the adopter to arrange the next steps.")}>
                          Accept
                        </button>
                        <button type="button" className="mr-btn danger" disabled={isBusy} onClick={() => act(row, ADOPTION_STATUS.REJECTED, "Request declined.")}>
                          Decline
                        </button>
                      </>
                    ) : null}
                    {tab === "requested" && (pending || row.status === ADOPTION_STATUS.ACCEPTED) ? (
                      <button type="button" className="mr-btn ghost" disabled={isBusy} onClick={() => act(row, ADOPTION_STATUS.WITHDRAWN, "Request withdrawn.")}>
                        Withdraw
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </StyledMatchRequests>
      <Footer />
    </>
  );
};

export default AdoptionRequests;
