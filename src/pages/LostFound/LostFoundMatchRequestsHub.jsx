import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { toast } from "react-toastify";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { StyledLostFound } from "./styledComponent";
import {
  MatchHubPage,
  MatchCard,
  MatchCardBody,
  MatchCardPhoto,
  MatchCardTop,
  MatchActions,
  MatchBtnDanger,
  MatchBtnGhost,
  MatchBtnPrimary,
  MatchChipRow,
  MatchKicker,
  MatchMessage,
  MatchMeta,
  MatchTitle,
  StatusChip,
} from "./lostFoundMatchStyled";
import {
  ClaimsSentUnavailableError,
  acceptMatchRequest,
  fetchIncomingMatchRequests,
  fetchSentMatchRequests,
  parseClaimApiError,
  rejectMatchRequest,
} from "../../utils/Functions/LostFound/lostFoundMatchRequestApi";
import { normalizeMatchRequestRow } from "../../utils/Functions/LostFound/lostFoundMatchRequestUtils";
import { formatLostFoundLastSeenLine, formatTimeSince } from "../../utils/Functions/LostFound/lostFoundUtils";
import defaultPhoto from "../../images/svgfiles/lost-found-pet-placeholder.svg";

function truncate(s, max = 160) {
  const t = String(s || "").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max).trim()}…`;
}

export function LostFoundMatchRequestsHubPage() {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const [loading, setLoading] = useState(true);
  const [incoming, setIncoming] = useState([]);
  const [busyId, setBusyId] = useState("");
  const [rejecting, setRejecting] = useState(null);
  const [tab, setTab] = useState("received");
  const [sent, setSent] = useState({ loading: false, loaded: false, rows: [], unavailable: false });

  const loadSent = useCallback(async () => {
    setSent((s) => ({ ...s, loading: true }));
    try {
      const raw = await fetchSentMatchRequests();
      const rows = (Array.isArray(raw) ? raw : []).map(normalizeMatchRequestRow).filter((r) => r && r.id);
      setSent({ loading: false, loaded: true, rows, unavailable: false });
    } catch (e) {
      if (e instanceof ClaimsSentUnavailableError) {
        setSent({ loading: false, loaded: true, rows: [], unavailable: true });
        return;
      }
      toast.error(parseClaimApiError(e) || "Could not load the claims you sent.");
      setSent({ loading: false, loaded: true, rows: [], unavailable: false });
    }
  }, []);

  useEffect(() => {
    if (tab === "sent" && currentUser && !sent.loaded && !sent.loading) loadSent();
  }, [tab, currentUser, sent.loaded, sent.loading, loadSent]);

  // `silent`: refresh after accept / reject — keep the current list on screen instead of the loader.
  const loadIncoming = useCallback(async ({ silent = false } = {}) => {
    if (!currentUser) {
      setIncoming([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const incRaw = await fetchIncomingMatchRequests();
      const rows = (Array.isArray(incRaw) ? incRaw : [])
        .map(normalizeMatchRequestRow)
        .filter((r) => r && r.id);
      setIncoming(rows);
    } catch (e) {
      toast.error(String(e?.message || e));
      setIncoming([]);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadIncoming();
  }, [loadIncoming]);

  const handleAccept = async (row) => {
    const claimId = row?.id;
    if (!claimId) {
      toast.error("Missing claim id for this request.");
      return;
    }
    const key = `${claimId}-accept`;
    try {
      setBusyId(key);
      const res = await acceptMatchRequest(claimId);
      toast.success("Request accepted.");
      await loadIncoming({ silent: true });
      const room =
        res?.chatRoomId ||
        res?.chat_room_id ||
        res?.roomId ||
        row.chatRoomId ||
        "";
      if (room) {
        navigate(`/lost-found/match-room/${encodeURIComponent(room)}`);
      }
    } catch (e) {
      toast.error(parseClaimApiError(e) || "Could not accept this request.");
    } finally {
      setBusyId("");
    }
  };

  const handleReject = async (row) => {
    const claimId = row?.id;
    if (!claimId) return;
    const key = `${claimId}-reject`;
    try {
      setBusyId(key);
      await rejectMatchRequest(claimId);
      toast.success("Request rejected.");
      setRejecting(null);
      await loadIncoming({ silent: true });
    } catch (e) {
      toast.error(parseClaimApiError(e) || "Could not reject this request.");
    } finally {
      setBusyId("");
    }
  };

  const renderLostLinkLine = (row) => {
    const lr = row.lostReport;
    if (!lr || typeof lr !== "object") return null;
    const name = lr.name || "Linked pet";
    const city = lr.location?.city || lr.city || "—";
    const t = lr.reportedAt || lr.crdt || lr.time;
    const ago = t != null && Number.isFinite(Number(t)) ? formatTimeSince(Number(t)) : "—";
    const addr = formatLostFoundLastSeenLine(lr);
    const place = addr && addr !== "—" ? addr : city;
    return (
      <MatchMeta>
        <strong>Lost pet linked:</strong> {name} · posted {ago} · {place}
      </MatchMeta>
    );
  };

  const renderIncomingCard = (row) => {
    const isBusy = busyId.startsWith(`${row.id}-`);
    const showReject = rejecting?.id === row.id;
    return (
      <MatchCard key={`${row.foundUid}-${row.id}`}>
        <MatchKicker>🐾 Someone thinks this may be their pet</MatchKicker>
        <MatchCardTop>
          <MatchCardPhoto>
            <img src={row.foundPhotoUrl || defaultPhoto} alt="" />
          </MatchCardPhoto>
          <MatchCardBody>
            <MatchTitle>{row.foundPetName}</MatchTitle>
            <MatchMeta>
              From <strong>{row.requesterName}</strong> · {row.timeLabel}
            </MatchMeta>
            <MatchMessage>&ldquo;{truncate(row.message)}&rdquo;</MatchMessage>
            {renderLostLinkLine(row)}
            <MatchChipRow>
              <StatusChip $status={row.status}>
                {row.status === "PENDING" ? "Pending" : row.status === "ACCEPTED" ? "Accepted" : row.status === "CANCELLED" ? "Cancelled" : "Rejected"}
              </StatusChip>
            </MatchChipRow>
            {row.status === "PENDING" ? (
              <>
                {showReject ? (
                  <MatchMeta style={{ marginTop: 8 }}>
                    Are you sure you want to reject this request?
                  </MatchMeta>
                ) : null}
                <MatchActions>
                  <MatchBtnPrimary
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAccept(row)}
                  >
                    {busyId === `${row.id}-accept` ? "Working…" : "Accept"}
                  </MatchBtnPrimary>
                  {!showReject ? (
                    <MatchBtnDanger type="button" disabled={isBusy} onClick={() => setRejecting(row)}>
                      Reject
                    </MatchBtnDanger>
                  ) : (
                    <>
                      <MatchBtnDanger type="button" disabled={isBusy} onClick={() => handleReject(row)}>
                        {busyId === `${row.id}-reject` ? "Working…" : "Yes, reject"}
                      </MatchBtnDanger>
                      <MatchBtnGhost type="button" disabled={isBusy} onClick={() => setRejecting(null)}>
                        Cancel
                      </MatchBtnGhost>
                    </>
                  )}
                </MatchActions>
              </>
            ) : row.status === "ACCEPTED" ? (
              <>
                <MatchMeta style={{ marginTop: 4, color: "#047857" }}>You accepted this request.</MatchMeta>
                {row.chatRoomId ? (
                  <MatchActions>
                    <MatchBtnPrimary
                      type="button"
                      onClick={() => navigate(`/lost-found/match-room/${encodeURIComponent(row.chatRoomId)}`)}
                    >
                      Open chat
                    </MatchBtnPrimary>
                  </MatchActions>
                ) : null}
              </>
            ) : row.status === "CANCELLED" ? (
              <MatchMeta style={{ marginTop: 4 }}>This claim was withdrawn.</MatchMeta>
            ) : (
              <MatchMeta style={{ marginTop: 4 }}>You declined this request.</MatchMeta>
            )}
          </MatchCardBody>
        </MatchCardTop>
      </MatchCard>
    );
  };

  const renderSentCard = (row) => (
    <MatchCard key={`sent-${row.foundUid}-${row.id}`}>
      <MatchKicker>🐾 Your claim</MatchKicker>
      <MatchCardTop>
        <MatchCardPhoto>
          <img src={row.foundPhotoUrl || defaultPhoto} alt="" />
        </MatchCardPhoto>
        <MatchCardBody>
          <MatchTitle>{row.foundPetName}</MatchTitle>
          <MatchMeta>Sent {row.timeLabel}</MatchMeta>
          {row.message ? <MatchMessage>&ldquo;{truncate(row.message)}&rdquo;</MatchMessage> : null}
          <MatchChipRow>
            <StatusChip $status={row.status}>
              {row.status === "PENDING" ? "Waiting for the finder" : row.status === "ACCEPTED" ? "Accepted" : row.status === "CANCELLED" ? "Cancelled" : "Not accepted"}
            </StatusChip>
          </MatchChipRow>
          <MatchActions>
            {row.foundUid ? (
              <MatchBtnGhost type="button" onClick={() => navigate(`/lost-found/${encodeURIComponent(row.foundUid)}`)}>
                View found pet
              </MatchBtnGhost>
            ) : null}
            {row.status === "ACCEPTED" && row.chatRoomId ? (
              <MatchBtnPrimary type="button" onClick={() => navigate(`/lost-found/match-room/${encodeURIComponent(row.chatRoomId)}`)}>
                Open chat
              </MatchBtnPrimary>
            ) : null}
          </MatchActions>
        </MatchCardBody>
      </MatchCardTop>
    </MatchCard>
  );

  const emptyStyle = { fontWeight: 700, color: "#64748b", marginTop: 18 };
  const tabStyle = (key) => ({
    border: "1px solid #d6dee8",
    borderRadius: 999,
    padding: "7px 16px",
    fontWeight: 800,
    cursor: "pointer",
    background: tab === key ? "#0066ba" : "#f8fafc",
    color: tab === key ? "white" : "#334155",
    borderColor: tab === key ? "#0066ba" : "#d6dee8",
  });

  return (
    <>
      <StyledLostFound>
        <div className="top">
          <div className="nav">
            <Navbar />
          </div>
          <div className="banner">
            <h1>Found-pet claims</h1>
            <p>Claims on pets you found, and claims you've made on pets others found.</p>
          </div>
          <div className="wave">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
              <path
                d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
                className="shape-fill"
              />
            </svg>
          </div>
        </div>

        <MatchHubPage className="content">
          <button type="button" className="pill" onClick={() => navigate("/lost-found")}>
            Back to Lost & Found
          </button>

          <div role="tablist" style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <button type="button" role="tab" aria-selected={tab === "received"} style={tabStyle("received")} onClick={() => setTab("received")}>
              On pets I found
            </button>
            <button type="button" role="tab" aria-selected={tab === "sent"} style={tabStyle("sent")} onClick={() => setTab("sent")}>
              Claims I sent
            </button>
          </div>

          {!currentUser ? (
            <p style={emptyStyle}>Sign in to view requests.</p>
          ) : tab === "sent" ? (
            sent.loading || !sent.loaded ? (
              <p style={emptyStyle}>Loading…</p>
            ) : sent.unavailable ? (
              <p style={emptyStyle}>Claims you've sent can't be shown yet — this is coming soon.</p>
            ) : sent.rows.length ? (
              <div style={{ marginTop: 18 }}>{sent.rows.map(renderSentCard)}</div>
            ) : (
              <p style={emptyStyle}>You haven&rsquo;t claimed any found pets.</p>
            )
          ) : loading ? (
            <p style={emptyStyle}>Loading…</p>
          ) : incoming.length ? (
            <div style={{ marginTop: 18 }}>{incoming.map(renderIncomingCard)}</div>
          ) : (
            <p style={emptyStyle}>
              No requests yet. When someone uses &ldquo;This might be my pet&rdquo; on a pet you found, it will show up
              here.
            </p>
          )}
        </MatchHubPage>
      </StyledLostFound>
      <Footer />
    </>
  );
}

export default LostFoundMatchRequestsHubPage;
