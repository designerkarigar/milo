import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledMatchRequests } from "./matchRequestsStyled";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import {
  MATCH_STATUS,
  acceptMatchRequest,
  blockPetForMatching,
  cancelMatchRequest,
  fetchBlockedPets,
  fetchMatchRequests,
  rejectMatchRequest,
  unblockPetForMatching,
} from "../../utils/Functions/Match/matchApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { MatchNotes } from "./MatchNotes";
import defaultAvatar from "../../images/Default_pfp.svg.png";

const TABS = [
  { key: "received", label: "Received" },
  { key: "sent", label: "Sent" },
  { key: "matches", label: "Matches" },
  { key: "blocked", label: "Blocked" },
];

const MATCHED_STATUSES = new Set([MATCH_STATUS.ACCEPTED, MATCH_STATUS.CONFIRMED, MATCH_STATUS.IN_PROGRESS, MATCH_STATUS.COMPLETED]);

const STATUS_LABEL = {
  INITIATED: "Pending",
  ACCEPTED: "Accepted",
  REJECTED: "Declined",
  CANCELED: "Withdrawn",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
  IN_PROGRESS: "In progress",
};

const petPhoto = (pet) => resolveS3Url(pet?.profilePhoto || pet?.photos?.[0]?.url || "") || defaultAvatar;
const ownerName = (user) => [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.userName || "a Milo member";
/** createdAt may be epoch millis (number or numeric string) or an ISO date string. */
const formatDate = (value) => {
  if (value === undefined || value === null || value === "") return "";
  const numeric = Number(value);
  const date = new Date(Number.isFinite(numeric) ? numeric : value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

/** From the signed-in user's point of view: which side of the request they are on. */
const perspective = (request, myUserName) => {
  const iSent = request.fromUserName === myUserName;
  return {
    iSent,
    myPet: iSent ? request.fromPet : request.toPet,
    otherPet: iSent ? request.toPet : request.fromPet,
    otherOwner: iSent ? request.toUser : request.fromUser,
  };
};

export const MatchRequests = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const myUserName = localStorage.getItem("username") || "";

  const [searchParams] = useSearchParams();
  const initialTab = TABS.some((t) => t.key === searchParams.get("tab")) ? searchParams.get("tab") : "received";
  const [tab, setTab] = useState(initialTab);
  const [requests, setRequests] = useState({ received: [], sent: [] });
  const [blocked, setBlocked] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");

  // `silent`: refresh after an action — keep the current list on screen instead of "Loading…".
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [received, sent, blockedPairs] = await Promise.all([
        fetchMatchRequests("received"),
        fetchMatchRequests("sent"),
        fetchBlockedPets().catch(() => null),
      ]);
      setRequests({ received, sent });
      if (blockedPairs) setBlocked(blockedPairs);
      else toast.error("We couldn't load your blocked pets.");
    } catch {
      toast.error("We couldn't load your match requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser, load]);

  const rows = useMemo(() => {
    if (tab === "received") return requests.received;
    if (tab === "sent") return requests.sent;
    const all = [...requests.received, ...requests.sent].filter((r) => MATCHED_STATUSES.has(r.status));
    const seen = new Set();
    return all.filter((r) => (seen.has(r.uid) ? false : seen.add(r.uid)));
  }, [tab, requests]);

  const run = async (key, action, successMessage) => {
    setBusyKey(key);
    try {
      await action();
      toast.success(successMessage);
      await load({ silent: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  };

  const replaceRequest = (updated) =>
    setRequests((prev) => ({
      received: prev.received.map((r) => (r.uid === updated.uid ? updated : r)),
      sent: prev.sent.map((r) => (r.uid === updated.uid ? updated : r)),
    }));

  const openPet = (pet) => {
    if (pet?.uid) navigate(`/pet/${pet.uid}`, { state: { readOnly: true, source: "match-requests" } });
  };

  const renderActions = (request, view) => {
    const busy = busyKey.startsWith(`${request.uid}:`);
    const pending = request.status === MATCH_STATUS.INITIATED;
    const buttons = [];
    if (pending && !view.iSent) {
      buttons.push(
        <button key="accept" type="button" className="mr-btn primary" disabled={busy}
          onClick={() => run(`${request.uid}:accept`, () => acceptMatchRequest(request.uid), "Match accepted!")}>
          Accept
        </button>,
        <button key="reject" type="button" className="mr-btn danger" disabled={busy}
          onClick={() => run(`${request.uid}:reject`, () => rejectMatchRequest(request.uid), "Request declined.")}>
          Decline
        </button>
      );
    }
    if (pending && view.iSent) {
      buttons.push(
        <button key="cancel" type="button" className="mr-btn ghost" disabled={busy}
          onClick={() => run(`${request.uid}:cancel`, () => cancelMatchRequest(request.uid), "Request withdrawn.")}>
          Withdraw
        </button>
      );
    }
    if (view.myPet?.uid && view.otherPet?.uid) {
      buttons.push(
        <button key="block" type="button" className="mr-btn ghost" disabled={busy}
          onClick={() =>
            run(
              `${request.uid}:block`,
              () => blockPetForMatching(view.myPet.uid, view.otherPet.uid),
              `${view.otherPet.name || "This pet"} won't be suggested to ${view.myPet.name || "your pet"} again.`
            )
          }>
          Block
        </button>
      );
    }
    return <div className="mr-actions">{buttons}</div>;
  };

  return (
    <>
      <StyledMatchRequests>
        <div className="mr-top">
          <Navbar />
          <div className="mr-banner">
            <h1>Match requests</h1>
            <p>Requests for your pets and the ones you've sent.</p>
          </div>
        </div>

        <div className="mr-content">
          <div className="mr-tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`mr-tab ${tab === t.key ? "active" : ""}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
            <button type="button" className="mr-tab" onClick={() => navigate("/match-making")}>
              ← Find matches
            </button>
          </div>

          {loading ? (
            <div className="mr-loading">Loading…</div>
          ) : tab === "blocked" ? (
            blocked.length === 0 ? (
              <div className="mr-empty">You haven't blocked any pets.</div>
            ) : (
              blocked.map(({ myPet, blockedUid, blockedPet }) => {
                const key = `${myPet.uid}:${blockedUid}`;
                const name = blockedPet?.name || "A pet that's no longer on Milo";
                return (
                  <div className="mr-card" key={key}>
                    <img
                      className="mr-photo"
                      src={petPhoto(blockedPet)}
                      alt={blockedPet?.name || "Pet"}
                      onClick={() => openPet(blockedPet)}
                      onError={(e) => {
                        e.target.src = defaultAvatar;
                      }}
                    />
                    <div className="mr-body">
                      <h3 className="mr-title">{name}</h3>
                      <p className="mr-meta">
                        {[blockedPet?.breed, blockedPet?.gender, blockedPet?.location?.city].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mr-meta">Blocked for {myPet.name || "your pet"}</p>
                    </div>
                    <div className="mr-actions">
                      <button
                        type="button"
                        className="mr-btn ghost"
                        disabled={busyKey === `${key}:unblock`}
                        onClick={() =>
                          run(
                            `${key}:unblock`,
                            () => unblockPetForMatching(myPet.uid, blockedUid),
                            `${blockedPet?.name || "This pet"} can be suggested to ${myPet.name || "your pet"} again.`
                          )
                        }
                      >
                        Unblock
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : rows.length === 0 ? (
            <div className="mr-empty">
              {tab === "received" && "No requests for your pets yet."}
              {tab === "sent" && "You haven't sent any match requests yet."}
              {tab === "matches" && "No accepted matches yet."}
            </div>
          ) : (
            rows.map((request) => {
              const view = perspective(request, myUserName);
              const headline = view.iSent
                ? `${view.myPet?.name || "Your pet"} → ${view.otherPet?.name || "a pet"}`
                : `${view.otherPet?.name || "A pet"} → ${view.myPet?.name || "your pet"}`;
              return (
                <div className="mr-card" key={request.uid}>
                  <img
                    className="mr-photo"
                    src={petPhoto(view.otherPet)}
                    alt={view.otherPet?.name || "Pet"}
                    onClick={() => openPet(view.otherPet)}
                    onError={(e) => {
                      e.target.src = defaultAvatar;
                    }}
                  />
                  <div className="mr-body">
                    <h3 className="mr-title">{headline}</h3>
                    <p className="mr-meta">
                      {[view.otherPet?.breed, view.otherPet?.gender, view.otherPet?.location?.city].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mr-meta">
                      {view.iSent ? "Sent to" : "From"} {ownerName(view.otherOwner)}
                      {formatDate(request.createdAt) ? ` · ${formatDate(request.createdAt)}` : ""}
                    </p>
                    <span className={`mr-status ${request.status}`}>{STATUS_LABEL[request.status] || request.status}</span>
                    <MatchNotes request={request} iSent={view.iSent} otherOwnerName={ownerName(view.otherOwner)} onSaved={replaceRequest} />
                  </div>
                  {renderActions(request, view)}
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

export default MatchRequests;
