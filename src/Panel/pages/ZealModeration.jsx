import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CBadge, CButton, CButtonGroup, CCard, CCardBody, CCardFooter, CCol, CContainer, CFormTextarea, CRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { MODERATION_ACTIONS, ZEAL_KINDS, deleteZealAsAdmin, fetchAllZeals, moderateZeal, moderationState } from "../../utils/Functions/Admin/zealModerationApi";
import { resolveS3Url } from "../../utils/Functions/Others/resolveS3Url";
import { videoSourceOf } from "../../utils/Functions/Zeals/zealsApi";
import { HlsVideo } from "../../components/HlsVideo";

const FILTERS = [
  ["PENDING", "Pending review"],
  ["PUBLISHED", "Published"],
  ["REJECTED", "Rejected / blocked"],
  ["ALL", "All"],
];

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleString() : "—");
const mediaOf = (zeal) => (Array.isArray(zeal.files) ? zeal.files.filter((f) => f && f.url) : []);

/** Actions offered for a post in a given state. */
const actionsFor = (stateKey) => (stateKey === "PUBLISHED" ? ["reject", "block"] : stateKey === "REJECTED" ? ["approve", "unblock"] : ["approve", "reject", "block"]);

const ZealModeration = () => {
  const [kind, setKind] = useState("IMAGE");
  const [filter, setFilter] = useState("PENDING");
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState("");
  const [reasonFor, setReasonFor] = useState(null); // { uid, action }
  const [reason, setReason] = useState("");
  const [fallbackNoticeShown, setFallbackNoticeShown] = useState(false);

  const load = useCallback(async () => {
    setItems(null);
    try {
      setItems(await fetchAllZeals(kind));
    } catch (err) {
      toast.error(err.message || "We couldn't load posts.");
      setItems([]);
    }
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { PENDING: 0, PUBLISHED: 0, REJECTED: 0, ALL: (items || []).length };
    (items || []).forEach((z) => {
      c[moderationState(z).key] += 1;
    });
    return c;
  }, [items]);

  const visible = useMemo(() => (items || []).filter((z) => filter === "ALL" || moderationState(z).key === filter), [items, filter]);

  const apply = async (zeal, action, why) => {
    setBusy(zeal.uid);
    try {
      const { fallbackUsed } = await moderateZeal(kind, zeal.uid, action, why);
      toast.success(`${MODERATION_ACTIONS[action].label}: done.`);
      if (fallbackUsed && !fallbackNoticeShown) {
        toast.info("Saved without an audit note — the /supervisorOperations route isn't on the API gateway yet.");
        setFallbackNoticeShown(true);
      }
      setReasonFor(null);
      setReason("");
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  const onAction = (zeal, action) => {
    if (MODERATION_ACTIONS[action].needsReason) {
      setReasonFor({ uid: zeal.uid, action });
      setReason("");
      return;
    }
    apply(zeal, action);
  };

  const remove = async (zeal) => {
    if (!window.confirm("Delete this post permanently? This can't be undone.")) return;
    setBusy(zeal.uid);
    try {
      await deleteZealAsAdmin(kind, zeal.uid);
      toast.success("Post deleted.");
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">Community moderation</h4>
        <CButtonGroup role="group" aria-label="Post type">
          {Object.entries(ZEAL_KINDS).map(([key, cfg]) => (
            <CButton key={key} color="primary" variant={kind === key ? undefined : "outline"} onClick={() => setKind(key)} aria-pressed={kind === key}>
              {cfg.label}
            </CButton>
          ))}
        </CButtonGroup>
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter by state">
        {FILTERS.map(([key, label]) => (
          <CButton key={key} size="sm" color="secondary" variant={filter === key ? undefined : "outline"} onClick={() => setFilter(key)} aria-pressed={filter === key}>
            {label} ({counts[key] ?? 0})
          </CButton>
        ))}
      </div>
      {items === null ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : visible.length === 0 ? (
        <p className="text-medium-emphasis">Nothing here.</p>
      ) : (
        <CRow xs={{ cols: 1 }} md={{ cols: 2 }} xl={{ cols: 3 }} className="g-3">
          {visible.map((zeal) => {
            const state = moderationState(zeal);
            const media = mediaOf(zeal);
            const source = kind === "VIDEO" ? videoSourceOf(zeal) : null;
            return (
              <CCol key={zeal.uid}>
                <CCard className="h-100">
                  {kind === "IMAGE" && media[0] ? <img src={resolveS3Url(media[0].url)} alt="" style={{ width: "100%", height: 220, objectFit: "cover" }} /> : null}
                  {source ? <HlsVideo src={source.src} hls={source.hls} style={{ width: "100%", height: 220, background: "#000" }} fallback="Video can't be played (missing or broken link)." /> : null}
                  <CCardBody>
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <strong>{zeal.title || zeal.description || "(no caption)"}</strong>
                      <CBadge color={state.color}>{state.label}</CBadge>
                    </div>
                    {zeal.title && zeal.description ? <p className="mb-1 small">{zeal.description}</p> : null}
                    <div className="small text-medium-emphasis">
                      by {zeal.userName || "unknown"} · {formatDate(zeal.crdt || zeal.time)}
                      {media.length > 1 ? ` · ${media.length} photos` : ""}
                    </div>
                    {kind === "VIDEO" ? (
                      <div className="small mt-1">
                        Transcoding: {zeal.processingStatus || "—"}
                        {source ? (
                          <>
                            {" · "}
                            <a href={source.src} target="_blank" rel="noreferrer">
                              Open video
                            </a>
                          </>
                        ) : (
                          " · no playable video stored"
                        )}
                      </div>
                    ) : null}
                    {state.last ? (
                      <div className="small mt-2">
                        Last action: <em>{state.last.action}</em>
                        {state.last.comment ? ` — “${state.last.comment}”` : ""} {state.last.userName ? `by ${state.last.userName}` : ""}
                      </div>
                    ) : null}
                    {reasonFor?.uid === zeal.uid ? (
                      <form
                        className="mt-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          apply(zeal, reasonFor.action, reason);
                        }}
                      >
                        <CFormTextarea id={`reason-${zeal.uid}`} label={`Reason (${MODERATION_ACTIONS[reasonFor.action].label.toLowerCase()}) — the author sees this`} rows={2} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
                        <div className="d-flex gap-2 mt-2">
                          <CButton type="submit" size="sm" color="danger" disabled={busy === zeal.uid || !reason.trim()}>
                            {MODERATION_ACTIONS[reasonFor.action].label}
                          </CButton>
                          <CButton type="button" size="sm" color="secondary" variant="outline" onClick={() => setReasonFor(null)}>
                            Cancel
                          </CButton>
                        </div>
                      </form>
                    ) : null}
                  </CCardBody>
                  <CCardFooter className="d-flex flex-wrap gap-2">
                    {actionsFor(state.key).map((action) => (
                      <CButton key={action} size="sm" color={MODERATION_ACTIONS[action].verified ? "success" : "danger"} variant="outline" disabled={Boolean(busy)} onClick={() => onAction(zeal, action)}>
                        {MODERATION_ACTIONS[action].label}
                      </CButton>
                    ))}
                    <CButton size="sm" color="dark" variant="ghost" disabled={Boolean(busy)} onClick={() => remove(zeal)}>
                      Delete
                    </CButton>
                  </CCardFooter>
                </CCard>
              </CCol>
            );
          })}
        </CRow>
      )}
    </CContainer>
  );
};

export default ZealModeration;
