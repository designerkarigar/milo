import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { toast } from "react-toastify";
import { useAuth } from "../../contexts/AuthContext";
import { signInUrl } from "../../utils/Functions/Others/signInRedirect";
import { StyledLostFound } from "./styledComponent";
import {
  StyledLostFoundDetailAside,
  StyledLostFoundDetailGrid,
  StyledMightBePetCTA,
  StyledOwnerContextStrip,
} from "./lostFoundDetailsStyled";
import {
  closeLostFoundReport,
  deleteLostFoundReport,
  fetchLostAndFoundById,
  markLostReportReunited,
  updateLostFoundReport,
} from "../../utils/Functions/LostFound/lostAndFoundApi";
import { LostFoundEditReportModal } from "./LostFoundEditReportModal";
import { fetchSightingsForReport } from "../../utils/Functions/LostFound/sightingsApi";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import {
  formatLostFoundLastSeenLine,
  formatTimeSince,
  getLostFoundReunionApiUid,
  getNormalizedLostFoundStatus,
  getSightingsApiReportId,
  hasVisibleReporterContact,
  isLostFoundReportOwner,
  normalizeLostFoundRecord,
  normalizeSightingRecords,
  pickOwnerReportStatusLabel,
  pickReunionStory,
} from "../../utils/Functions/LostFound/lostFoundUtils";
import defaultPhoto from "../../images/svgfiles/lost-found-pet-placeholder.svg";
import { LostFoundPetPhoto } from "./LostFoundPetPhoto";
import { resolveS3UrlForDisplay } from "../../utils/Functions/Others/resolveS3Url";
import { LostFoundContactReporterModal } from "./LostFoundContactReporterModal";
import { ReportUserButton } from "../../components/ReportUser/ReportUserButton";
import { LostFoundSightingsPanel } from "./LostFoundSightingsPanel";
import { LostFoundMarkReunitedModal } from "./LostFoundMarkReunitedModal";
import { LostFoundMightBeMyPetModal, sessionSentKey } from "./LostFoundMightBeMyPetModal";
/**
 * Public page: guests see the report (without the reporter's contact details). Sightings, "might be my pet", contact
 * and reporting a user need sign-in — the buttons send guests to sign in and back here.
 */
export const LostFoundDetailsPage = () => {
  const { uid } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [reunitedModalOpen, setReunitedModalOpen] = useState(false);
  const [reuniteSubmitting, setReuniteSubmitting] = useState(false);
  const [sightings, setSightings] = useState([]);
  const [sightingsLoading, setSightingsLoading] = useState(false);
  const [sightingsPanelOpen, setSightingsPanelOpen] = useState(false);
  const [mightBeModalOpen, setMightBeModalOpen] = useState(false);
  const [matchRequestSent, setMatchRequestSent] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [ownerBusy, setOwnerBusy] = useState("");

  const signedIn = Boolean(currentUser);
  const reloadItemFromList = useCallback(async () => {
    const found = await fetchLostAndFoundById(uid, { signedIn });
    setItem(found ? normalizeLostFoundRecord(found) : null);
  }, [uid, signedIn]);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        await reloadItemFromList();
      } catch (error) {
        toast.error(String(error?.message || error));
        setItem(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [uid, reloadItemFromList]);

  const isOwner = useMemo(() => isLostFoundReportOwner(item, currentUser), [item, currentUser]);
  const statusNorm = useMemo(() => (item ? getNormalizedLostFoundStatus(item) : ""), [item]);

  const hasSessionAuth = Boolean(currentUser);

  const isActiveLost = statusNorm === "LOST";
  const shouldFetchSightings = Boolean(item && isActiveLost && hasSessionAuth);
  const reportIdForSightings = useMemo(() => (item ? getSightingsApiReportId(item) : ""), [item]);

  useEffect(() => {
    if (!shouldFetchSightings || !reportIdForSightings) {
      setSightings([]);
      setSightingsLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setSightingsLoading(true);
        const raw = await fetchSightingsForReport(reportIdForSightings);
        if (cancelled) return;
        setSightings(normalizeSightingRecords(raw));
      } catch (error) {
        if (!cancelled) {
          setSightings([]);
          const status = error?.response?.status;
          if (status === 404 || status === 405 || status === 401 || status === 403) {
            return;
          }
          const msg = String(error?.response?.data?.message || error?.message || error);
          toast.error(msg || "Could not load sightings.");
        }
      } finally {
        if (!cancelled) setSightingsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shouldFetchSightings, reportIdForSightings]);

  const isFoundReport = statusNorm === "FOUND";
  const foundApiUid = useMemo(
    () => (item && isFoundReport ? getLostFoundReunionApiUid(item, uid) : ""),
    [item, isFoundReport, uid]
  );

  useEffect(() => {
    if (!item || !isFoundReport || isOwner || !hasSessionAuth || !foundApiUid) {
      setMatchRequestSent(false);
      return;
    }
    try {
      setMatchRequestSent(sessionStorage.getItem(sessionSentKey(foundApiUid)) === "1");
    } catch {
      setMatchRequestSent(false);
    }
  }, [item, isFoundReport, isOwner, hasSessionAuth, foundApiUid]);

  const sortedSightings = useMemo(() => {
    return [...sightings].sort((a, b) => {
      const ta = new Date(a.seenAt).getTime();
      const tb = new Date(b.seenAt).getTime();
      return ta - tb;
    });
  }, [sightings]);

  const showOwnerContextStrip = Boolean(
    (isActiveLost && (isOwner || sortedSightings.length > 0)) || statusNorm === "REUNITED"
  );

  const title = useMemo(() => {
    const status =
      (item && getNormalizedLostFoundStatus(item)) ||
      String(item?.status || "").trim().toUpperCase();
    if (status === "FOUND") return `Found: ${item?.name || "Unknown Pet"}`;
    if (status === "REUNITED") return `Reunited: ${item?.name || "Unknown Pet"}`;
    if (status === "RESOLVED") return `Closed: ${item?.name || "Unknown Pet"}`;
    return `Lost: ${item?.name || "Unknown Pet"}`;
  }, [item]);

  const lastSeenLine = useMemo(() => formatLostFoundLastSeenLine(item), [item]);
  const ownerStatusLabel = useMemo(() => pickOwnerReportStatusLabel(item), [item]);
  const reunionStory = useMemo(() => pickReunionStory(item), [item]);

  /** Guests: sign in, then come back to this report. */
  const askToSignIn = () => navigate(signInUrl(`/lost-found/${encodeURIComponent(uid || "")}`));

  const handleReporterContactClick = () => {
    if (!item) return;
    if (!signedIn) {
      askToSignIn();
      return;
    }
    const ok = hasVisibleReporterContact(item);
    if (!ok) {
      toast.info("This reporter has not shared contact details (or none are visible).");
      return;
    }
    setContactModalOpen(true);
  };

  const reportRouteId = uid ? encodeURIComponent(uid) : "";
  const showSightingsLaunch = Boolean(isActiveLost && hasSessionAuth);

  const ownerApiUid = item ? getLostFoundReunionApiUid(item, uid) : "";
  const isClosed = statusNorm === "REUNITED" || statusNorm === "RESOLVED";

  const handleSaveEdit = async (values) => {
    try {
      setOwnerBusy("edit");
      await updateLostFoundReport(ownerApiUid, values);
      await reloadItemFromList();
      setEditOpen(false);
      toast.success("Report updated.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setOwnerBusy("");
    }
  };

  const handleCloseReport = async () => {
    if (!window.confirm("Close this report? It will no longer appear as an active found pet.")) return;
    try {
      setOwnerBusy("close");
      await closeLostFoundReport(ownerApiUid);
      await reloadItemFromList();
      toast.success("Report closed. Thank you for helping!");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setOwnerBusy("");
    }
  };

  const handleDeleteReport = async () => {
    if (!window.confirm("Delete this report permanently? Sightings and requests linked to it will no longer be reachable.")) return;
    try {
      setOwnerBusy("delete");
      await deleteLostFoundReport(ownerApiUid);
      toast.success("Report deleted.");
      navigate("/lost-found", { replace: true });
    } catch (error) {
      toast.error(error.message);
      setOwnerBusy("");
    }
  };

  const handleConfirmReunited = async ({ reunionMessage, reunionPhotoFile }) => {
    if (!item) return;
    try {
      setReuniteSubmitting(true);
      let reunionPhoto = "";
      if (reunionPhotoFile) {
        reunionPhoto = await uploadPetImageToFirebase({ file: reunionPhotoFile, currentUser });
      }
      const reunionUid = getLostFoundReunionApiUid(item, uid);
      if (!reunionUid) {
        toast.error("Missing report id for reunion.");
        return;
      }
      const updatedRow = await markLostReportReunited(reunionUid, {
        reunionMessage,
        reunionPhoto,
      });
      if (updatedRow) {
        setItem(normalizeLostFoundRecord(updatedRow));
      } else {
        await reloadItemFromList();
      }
      setSightings([]);
      setReunitedModalOpen(false);
      toast.success(
        "Wonderful news — your pet is marked as reunited. The community is cheering for you and your family!"
      );
    } catch (error) {
      const msg = String(error?.response?.data?.message || error?.message || error);
      toast.error(msg || "Could not update this report. Please try again.");
    } finally {
      setReuniteSubmitting(false);
    }
  };

  return (
    <>
      <StyledLostFound>
        <div className="top">
          <div className="nav">
            <Navbar />
          </div>
          <div className="banner">
            <h1>Details</h1>
            <p>{title}</p>
          </div>
          <div className="wave">
            <svg
              data-name="Layer 1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
            >
              <path
                d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
                className="shape-fill"
              />
            </svg>
          </div>
        </div>

        <div className="content">
          <div className="toolbar">
            <button type="button" className="pill" onClick={() => navigate("/lost-found")}>
              Back
            </button>
          </div>

          {loading ? (
            <div className="loading">Loading...</div>
          ) : !item ? (
            <div className="empty">Report not found.</div>
          ) : (
            <>
              {showOwnerContextStrip ? (
                <StyledOwnerContextStrip>
                  <span
                    className={`strip-badge ${statusNorm === "REUNITED" ? "strip-badge-reunited" : ""}`}
                    aria-label={statusNorm === "REUNITED" ? "Reunited" : "Lost"}
                  >
                    {statusNorm === "REUNITED" ? "Reunited" : "Lost"}
                  </span>
                  <strong>Last seen:</strong> {lastSeenLine}
                  <span style={{ margin: "0 6px", color: "#cbd5e1" }}>|</span>
                  <strong>Status:</strong> {ownerStatusLabel}
                </StyledOwnerContextStrip>
              ) : null}

              <StyledLostFoundDetailGrid>
                <StyledLostFoundDetailAside>
                  <div className="photo-card card">
                    <LostFoundPetPhoto record={item} fallbackSrc={defaultPhoto} alt={item?.name || "Pet"} />
                    {showSightingsLaunch ? (
                      <div className="sightings-launch-wrap">
                        <button
                          type="button"
                          className="sightings-launch-btn"
                          data-loading={sightingsLoading}
                          onClick={() => setSightingsPanelOpen(true)}
                        >
                          <span aria-hidden>👀</span>
                          <span>
                            {sightingsLoading
                              ? "Loading sightings…"
                              : `${sortedSightings.length} Sighting${sortedSightings.length === 1 ? "" : "s"}`}
                          </span>
                        </button>
                      </div>
                    ) : null}
                    {statusNorm === "REUNITED" ? (
                      <div
                        style={{
                          position: "absolute",
                          top: 12,
                          left: 12,
                          zIndex: 5,
                          padding: "6px 12px",
                          borderRadius: 999,
                          fontWeight: 900,
                          fontSize: "0.72rem",
                          letterSpacing: "0.06em",
                          textTransform: "uppercase",
                          background: "linear-gradient(135deg, #22c55e, #059669)",
                          color: "#fff",
                          boxShadow: "0 8px 20px rgba(15,23,42,0.2)",
                        }}
                      >
                        REUNITED
                      </div>
                    ) : null}
                  </div>
                </StyledLostFoundDetailAside>
                <div
                  style={{
                    background: "white",
                    border: "1px solid #ececf4",
                    borderRadius: 16,
                    padding: 16,
                  }}
                >
                  <h2 style={{ marginTop: 0 }}>{title}</h2>
                  <p style={{ marginTop: 6, color: "#5b6770", fontWeight: 700 }}>
                    Reported {formatTimeSince(item?.reportedAt || item?.upddt || item?.crdt)}
                  </p>
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    <div>
                      <strong>Breed:</strong> {item?.breed || "Unknown"}
                    </div>
                    <div>
                      <strong>Color:</strong> {item?.color || "Unknown"}
                    </div>
                    <div>
                      <strong>Gender:</strong> {item?.gender || "Unknown"}
                    </div>
                    <div>
                      <strong>City:</strong> {item?.location?.city || "—"}
                    </div>
                    <div>
                      <strong>ZIP:</strong> {item?.location?.zip || "—"}
                    </div>
                    <div>
                      <strong>Description:</strong> {item?.description || "—"}
                    </div>
                  </div>

                  {statusNorm === "REUNITED" && (reunionStory.message || reunionStory.photoUrl) ? (
                    <div
                      style={{
                        marginTop: 16,
                        padding: 14,
                        borderRadius: 14,
                        background: "linear-gradient(135deg, rgba(220,252,231,0.5), rgba(240,253,250,0.9))",
                        border: "1px solid rgba(34,197,94,0.25)",
                      }}
                    >
                      <strong style={{ color: "#047857" }}>Reunion story</strong>
                      {reunionStory.message ? (
                        <p style={{ margin: "8px 0 0", color: "#334155", lineHeight: 1.5, fontWeight: 600 }}>
                          {reunionStory.message}
                        </p>
                      ) : null}
                      {reunionStory.photoUrl ? (
                        <img
                          src={resolveS3UrlForDisplay(reunionStory.photoUrl)}
                          alt="Reunion"
                          style={{ marginTop: 10, maxWidth: "100%", borderRadius: 12, maxHeight: 220, objectFit: "cover" }}
                        />
                      ) : null}
                    </div>
                  ) : null}

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                    {!isOwner ? (
                      <button type="button" className="primary" onClick={handleReporterContactClick}>
                        Contact Reporter
                      </button>
                    ) : null}
                    {isFoundReport && !isOwner ? (
                      <StyledMightBePetCTA style={{ flex: "1 1 100%", marginTop: 0 }}>
                        <button
                          type="button"
                          className="might-be-btn"
                          disabled={matchRequestSent}
                          onClick={() => (hasSessionAuth ? setMightBeModalOpen(true) : askToSignIn())}
                        >
                          {matchRequestSent ? "Request Sent" : "🐾 This Might Be My Pet"}
                        </button>
                        {!matchRequestSent ? (
                          <p className="might-be-helper">
                            Send a private request to the finder and connect safely.
                          </p>
                        ) : null}
                      </StyledMightBePetCTA>
                    ) : null}
                    {isActiveLost ? (
                      <button
                        type="button"
                        className="pill"
                        onClick={() => navigate(`/lost-found/${reportRouteId}/sighting`)}
                      >
                        I Have Seen This Pet
                      </button>
                    ) : null}
                    {isOwner && isActiveLost ? (
                      <button type="button" className="primary" onClick={() => setReunitedModalOpen(true)}>
                        🎉 Mark as Reunited
                      </button>
                    ) : null}
                    {!isOwner && hasSessionAuth ? <ReportUserButton userName={item?.userName} displayName="the reporter" className="pill" label="Report user" /> : null}
                  </div>
                  {isOwner && ownerApiUid ? (
                    <div className="owner-manage" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                      {!isClosed ? (
                        <button type="button" className="pill" disabled={Boolean(ownerBusy)} onClick={() => setEditOpen(true)}>
                          Edit report
                        </button>
                      ) : null}
                      {isFoundReport ? (
                        <button type="button" className="pill" disabled={Boolean(ownerBusy)} onClick={handleCloseReport}>
                          {ownerBusy === "close" ? "Closing…" : "Close report"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="pill"
                        style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                        disabled={Boolean(ownerBusy)}
                        onClick={handleDeleteReport}
                      >
                        {ownerBusy === "delete" ? "Deleting…" : "Delete report"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </StyledLostFoundDetailGrid>
            </>
          )}
        </div>
      </StyledLostFound>

      {item && showSightingsLaunch ? (
        <LostFoundSightingsPanel
          open={sightingsPanelOpen}
          onClose={() => setSightingsPanelOpen(false)}
          reportUidEncoded={reportRouteId}
          sightings={sortedSightings}
          loading={sightingsLoading}
          petName={item?.name || ""}
        />
      ) : null}

      <LostFoundMarkReunitedModal
        isOpen={reunitedModalOpen}
        onClose={() => {
          if (!reuniteSubmitting) setReunitedModalOpen(false);
        }}
        onConfirm={handleConfirmReunited}
        submitting={reuniteSubmitting}
      />

      <LostFoundEditReportModal
        isOpen={editOpen}
        report={item}
        onClose={() => {
          if (ownerBusy !== "edit") setEditOpen(false);
        }}
        onSave={handleSaveEdit}
        submitting={ownerBusy === "edit"}
      />

      <LostFoundContactReporterModal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        report={item}
      />

      {item && isFoundReport && foundApiUid ? (
        <LostFoundMightBeMyPetModal
          isOpen={mightBeModalOpen}
          onClose={() => setMightBeModalOpen(false)}
          foundReportUid={foundApiUid}
          currentUser={currentUser}
          onSent={() => setMatchRequestSent(true)}
        />
      ) : null}

      <Footer />
    </>
  );
};

export default LostFoundDetailsPage;
