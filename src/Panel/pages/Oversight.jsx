import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CBadge, CButton, CContainer, CFormLabel, CFormTextarea, CNav, CNavItem, CNavLink, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import {
  ADOPTION_ADMIN_ACTIONS,
  CLAIM_CLOSABLE,
  LF_STATUSES,
  REPORT_CLOSABLE,
  closeClaim,
  closeReport,
  countBy,
  isStatusIn,
  loadAdoptionListings,
  loadAdoptionRequests,
  loadClaims,
  loadLostFoundReports,
  loadSightings,
  removeLostFoundReport,
  removeSighting,
  setAdoptionStatus,
  takeDownAdoptionListing,
  TAKE_DOWN_REASON_MAX,
} from "../../utils/Functions/Admin/oversightApi";
import { CLAIM_CLOSE_REASON_MAX } from "../../utils/Functions/LostFound/lostFoundMatchRequestApi";

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleDateString() : "—");
const STATUS_COLOR = {
  LOST: "danger",
  ACTIVE: "danger",
  FOUND: "info",
  REUNITED: "success",
  RESOLVED: "secondary",
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "secondary",
  WITHDRAWN: "secondary",
  CANCELLED: "secondary",
};
const Status = ({ value }) => <CBadge color={STATUS_COLOR[String(value).toUpperCase()] || "dark"}>{value || "—"}</CBadge>;

// `statusFilter: false` — the rows have no status, so no filter buttons.
const TABS = [
  { key: "reports", label: "Lost & Found reports", load: loadLostFoundReports },
  { key: "sightings", label: "Sightings", load: loadSightings, statusFilter: false },
  { key: "claims", label: "Found-pet claims", load: loadClaims },
  { key: "listings", label: "Adoption listings", load: loadAdoptionListings, statusFilter: false },
  { key: "adoption", label: "Adoption requests", load: loadAdoptionRequests },
];
const PetSummary = ({ pet }) => [pet.name, pet.breed, pet.petType].filter(Boolean).join(" · ") || "—";

/**
 * /dashboard/oversight — Trust & Safety view of L&F reports, sightings, found-pet claims, adoption listings and
 * adoption requests. Actions: close (RESOLVED) or delete a report; delete a sighting; close a pending/accepted claim
 * with a reason; take a pet off the adoption list; reject a pending adoption request or cancel an accepted one.
 * Claim and adoption-request actions notify both parties.
 */
const Oversight = () => {
  const [tab, setTab] = useState("reports");
  const [loaded, setLoaded] = useState(null); // { tab, rows, unavailable? }
  const [status, setStatus] = useState("ALL");
  const [busy, setBusy] = useState("");
  // Claim close needs a reason (shown to both parties), so it opens an inline form under the row.
  const [closing, setClosing] = useState(null); // { id, reason }
  // Rows belong to the tab they were loaded for — never render one tab's rows with another tab's columns.
  const data = loaded && loaded.tab === tab ? loaded : null;

  // `silent`: refresh after an action — keep the current rows on screen instead of showing the loader.
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoaded(null);
    try {
      setLoaded({ tab, ...(await TABS.find((t) => t.key === tab).load()) });
    } catch (err) {
      toast.error(err.message || "We couldn't load this list.");
      setLoaded({ tab, rows: [] });
    }
  }, [tab]);

  useEffect(() => {
    setStatus("ALL");
    setClosing(null);
    load();
  }, [load]);

  const counts = useMemo(() => countBy(data?.rows, "status"), [data]);
  const statuses = tab === "reports" ? LF_STATUSES : Object.keys(counts);
  const showStatusFilter = TABS.find((t) => t.key === tab).statusFilter !== false;
  const rows = useMemo(() => (data?.rows || []).filter((r) => status === "ALL" || String(r.status).toUpperCase() === status), [data, status]);

  // `busy` = "<action>:<row id>" while one row action runs; every action button is disabled meanwhile.
  // `done` is the success toast, or a function of the action's result that returns it.
  const run = async (busyKey, action, done) => {
    setBusy(busyKey);
    try {
      const result = await action();
      toast.success(typeof done === "function" ? done(result) : done);
      await load({ silent: true });
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy("");
    }
  };

  const remove = (report) => {
    if (!window.confirm(`Delete this ${String(report.status).toLowerCase()} report permanently?`)) return;
    run(`delete:${report.uid}`, () => removeLostFoundReport(report.uid), "Report deleted.");
  };

  const deleteSighting = (sighting) => {
    if (!window.confirm("Delete this sighting permanently? The report owner no longer sees it.")) return;
    run(`sighting:${sighting.uid}`, () => removeSighting(sighting.uid), "Sighting deleted.");
  };

  const takeDown = (pet) => {
    const name = pet.name || "this pet";
    const entered = window.prompt(`Take ${name} off the adoption list? The pet profile is kept; open requests are closed and the owner sees your reason.\n\nReason:`);
    if (entered === null) return;
    const reason = entered.trim();
    if (!reason || reason.length > TAKE_DOWN_REASON_MAX) {
      toast.error(`Enter a reason (up to ${TAKE_DOWN_REASON_MAX} characters).`);
      return;
    }
    run(
      `listing:${pet.uid}`,
      () => takeDownAdoptionListing(pet.uid, reason),
      ({ closedRequests }) => `Removed from the adoption list. ${closedRequests} open request${closedRequests === 1 ? "" : "s"} closed; the owner was notified.`,
    );
  };

  const close = (report) => {
    if (!window.confirm(`Close this ${String(report.status).toLowerCase()} report? It's marked RESOLVED and leaves the public lists.`)) return;
    run(`close:${report.uid}`, () => closeReport(report.uid), "Report closed.");
  };

  const moveAdoption = (request) => {
    const step = ADOPTION_ADMIN_ACTIONS[String(request.status).toUpperCase()];
    if (!window.confirm(step.confirm)) return;
    run(`adoption:${request.uid}`, () => setAdoptionStatus(request.uid, step.status), step.done);
  };

  const submitClaimClose = async (event) => {
    event.preventDefault();
    if (await run(`claim:${closing.id}`, () => closeClaim(closing.id, closing.reason), "Claim closed. Both parties were notified.")) setClosing(null);
  };

  const label = (key, idle, working) => (busy === key ? working : idle);

  return (
    <CContainer fluid className="py-3">
      <h4>Oversight</h4>
      <CNav variant="tabs" className="mb-3" role="tablist">
        {TABS.map(({ key, label }) => (
          <CNavItem key={key}>
            <CNavLink component="button" type="button" active={tab === key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {label}
            </CNavLink>
          </CNavItem>
        ))}
      </CNav>
      {data === null ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : (
        <>
          {data.unavailable ? <p className="text-warning">{data.unavailable}</p> : null}
          {tab === "claims" ? <p className="small text-medium-emphasis">Lists every claim once the 2026-12-01 backend is deployed (before that: claims on your own reports only).</p> : null}
          {showStatusFilter ? (
            <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter by status">
              {["ALL", ...statuses].map((s) => (
                <CButton key={s} size="sm" color="secondary" variant={status === s ? undefined : "outline"} aria-pressed={status === s} onClick={() => setStatus(s)}>
                  {s === "ALL" ? "All" : s} ({s === "ALL" ? data.rows.length : counts[s] || 0})
                </CButton>
              ))}
            </div>
          ) : (
            <p className="small text-medium-emphasis">{data.rows.length} in total</p>
          )}
          {rows.length === 0 ? (
            <p className="text-medium-emphasis">Nothing here.</p>
          ) : (
            <CTable small responsive hover>
              <CTableHead>
                {tab === "reports" ? (
                  <CTableRow>
                    <CTableHeaderCell>Reported</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Pet</CTableHeaderCell>
                    <CTableHeaderCell>City</CTableHeaderCell>
                    <CTableHeaderCell>By</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                ) : tab === "sightings" ? (
                  <CTableRow>
                    <CTableHeaderCell>Seen</CTableHeaderCell>
                    <CTableHeaderCell>By</CTableHeaderCell>
                    <CTableHeaderCell>Notes</CTableHeaderCell>
                    <CTableHeaderCell>City</CTableHeaderCell>
                    <CTableHeaderCell>Photo</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                ) : tab === "listings" ? (
                  <CTableRow>
                    <CTableHeaderCell>Updated</CTableHeaderCell>
                    <CTableHeaderCell>Pet</CTableHeaderCell>
                    <CTableHeaderCell>Owner</CTableHeaderCell>
                    <CTableHeaderCell>City</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                ) : tab === "claims" ? (
                  <CTableRow>
                    <CTableHeaderCell>Created</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Claimant</CTableHeaderCell>
                    <CTableHeaderCell>Finder</CTableHeaderCell>
                    <CTableHeaderCell>Message</CTableHeaderCell>
                    <CTableHeaderCell>Found report</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                ) : (
                  <CTableRow>
                    <CTableHeaderCell>Updated</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Adopter</CTableHeaderCell>
                    <CTableHeaderCell>Owner</CTableHeaderCell>
                    <CTableHeaderCell>Pet</CTableHeaderCell>
                    <CTableHeaderCell>Message</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                )}
              </CTableHead>
              <CTableBody>
                {rows.map((r) =>
                  tab === "reports" ? (
                    <CTableRow key={r.uid}>
                      <CTableDataCell>{formatDate(r.reportedAt || r.crdt)}</CTableDataCell>
                      <CTableDataCell>
                        <Status value={r.status} />
                      </CTableDataCell>
                      <CTableDataCell>{[r.name, r.breed, r.petType].filter(Boolean).join(" · ") || "—"}</CTableDataCell>
                      <CTableDataCell>{r.location?.city || "—"}</CTableDataCell>
                      <CTableDataCell className="small">{r.userName || "—"}</CTableDataCell>
                      <CTableDataCell className="text-nowrap">
                        <a className="btn btn-sm btn-outline-primary me-1" href={`/lost-found/${encodeURIComponent(r.uid)}`} target="_blank" rel="noreferrer">
                          Open
                        </a>
                        {isStatusIn(r, REPORT_CLOSABLE) ? (
                          <CButton size="sm" color="secondary" variant="outline" className="me-1" disabled={Boolean(busy)} onClick={() => close(r)}>
                            {label(`close:${r.uid}`, "Close", "Closing…")}
                          </CButton>
                        ) : null}
                        <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => remove(r)}>
                          {label(`delete:${r.uid}`, "Delete", "Deleting…")}
                        </CButton>
                      </CTableDataCell>
                    </CTableRow>
                  ) : tab === "sightings" ? (
                    <CTableRow key={r.uid}>
                      <CTableDataCell>{formatDate(r.seenAt || r.crdt)}</CTableDataCell>
                      <CTableDataCell className="small">{r.userName || "—"}</CTableDataCell>
                      <CTableDataCell className="small">{r.notes || "—"}</CTableDataCell>
                      <CTableDataCell>{r.location?.city || "—"}</CTableDataCell>
                      <CTableDataCell>
                        {r.photoUrl ? (
                          <a href={r.photoUrl} target="_blank" rel="noreferrer">
                            View
                          </a>
                        ) : (
                          "—"
                        )}
                      </CTableDataCell>
                      <CTableDataCell className="text-nowrap">
                        {r.reportId ? (
                          <a className="btn btn-sm btn-outline-primary me-1" href={`/lost-found/${encodeURIComponent(r.reportId)}/sightings/${encodeURIComponent(r.uid)}`} target="_blank" rel="noreferrer">
                            Open
                          </a>
                        ) : null}
                        <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => deleteSighting(r)}>
                          {label(`sighting:${r.uid}`, "Delete", "Deleting…")}
                        </CButton>
                      </CTableDataCell>
                    </CTableRow>
                  ) : tab === "listings" ? (
                    <CTableRow key={r.uid}>
                      <CTableDataCell>{formatDate(r.upddt || r.crdt)}</CTableDataCell>
                      <CTableDataCell>
                        <PetSummary pet={r} />
                      </CTableDataCell>
                      <CTableDataCell className="small">{r.userName || "—"}</CTableDataCell>
                      <CTableDataCell>{r.location?.city || "—"}</CTableDataCell>
                      <CTableDataCell className="text-nowrap">
                        <a className="btn btn-sm btn-outline-primary me-1" href={`/pet/${encodeURIComponent(r.uid)}`} target="_blank" rel="noreferrer">
                          Open
                        </a>
                        <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => takeDown(r)}>
                          {label(`listing:${r.uid}`, "Take down", "Saving…")}
                        </CButton>
                      </CTableDataCell>
                    </CTableRow>
                  ) : tab === "claims" ? (
                    <React.Fragment key={r._id}>
                      <CTableRow>
                        <CTableDataCell>{formatDate(r.createdAt)}</CTableDataCell>
                        <CTableDataCell>
                          <Status value={r.status} />
                        </CTableDataCell>
                        <CTableDataCell className="small">{r.requestedBy || "—"}</CTableDataCell>
                        <CTableDataCell className="small">{r.finderUserId || "—"}</CTableDataCell>
                        <CTableDataCell className="small">
                          {r.message || "—"}
                          {r.cancelReason ? (
                            <div className="text-medium-emphasis mt-1">
                              Closed{r.cancelledBy ? ` by ${r.cancelledBy}` : ""}: {r.cancelReason}
                            </div>
                          ) : null}
                        </CTableDataCell>
                        <CTableDataCell>
                          {r.foundReportId ? (
                            <a href={`/lost-found/${encodeURIComponent(r.foundReportId)}`} target="_blank" rel="noreferrer">
                              Open
                            </a>
                          ) : (
                            "—"
                          )}
                        </CTableDataCell>
                        <CTableDataCell className="text-nowrap">
                          {isStatusIn(r, CLAIM_CLOSABLE) && closing?.id !== r._id ? (
                            <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => setClosing({ id: r._id, reason: "" })}>
                              Close claim
                            </CButton>
                          ) : null}
                        </CTableDataCell>
                      </CTableRow>
                      {closing?.id === r._id ? (
                        <CTableRow>
                          <CTableDataCell colSpan={7}>
                            <form onSubmit={submitClaimClose} aria-label="Close claim">
                              <CFormLabel htmlFor={`close-reason-${r._id}`}>Reason for closing (shown to the claimant and the finder)</CFormLabel>
                              <CFormTextarea
                                id={`close-reason-${r._id}`}
                                rows={2}
                                maxLength={CLAIM_CLOSE_REASON_MAX}
                                value={closing.reason}
                                onChange={(e) => setClosing({ id: r._id, reason: e.target.value })}
                              />
                              <div className="d-flex align-items-center gap-2 mt-2">
                                <CButton type="submit" size="sm" color="danger" disabled={Boolean(busy) || !closing.reason.trim()}>
                                  {label(`claim:${r._id}`, "Close claim", "Closing…")}
                                </CButton>
                                <CButton type="button" size="sm" color="secondary" variant="ghost" disabled={Boolean(busy)} onClick={() => setClosing(null)}>
                                  Keep open
                                </CButton>
                                <span className="small text-medium-emphasis ms-auto">
                                  {closing.reason.length}/{CLAIM_CLOSE_REASON_MAX}
                                </span>
                              </div>
                            </form>
                          </CTableDataCell>
                        </CTableRow>
                      ) : null}
                    </React.Fragment>
                  ) : (
                    <CTableRow key={r.uid}>
                      <CTableDataCell>{formatDate(r.updatedAt || r.createdAt)}</CTableDataCell>
                      <CTableDataCell>
                        <Status value={r.status} />
                      </CTableDataCell>
                      <CTableDataCell className="small">{r.requestedBy || "—"}</CTableDataCell>
                      <CTableDataCell className="small">{r.petOwner || "—"}</CTableDataCell>
                      <CTableDataCell>
                        {r.petId ? (
                          <a href={`/pet/${encodeURIComponent(r.petId)}`} target="_blank" rel="noreferrer">
                            Open
                          </a>
                        ) : (
                          "—"
                        )}
                      </CTableDataCell>
                      <CTableDataCell className="small">{r.message || "—"}</CTableDataCell>
                      <CTableDataCell className="text-nowrap">
                        {ADOPTION_ADMIN_ACTIONS[String(r.status).toUpperCase()] ? (
                          <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => moveAdoption(r)}>
                            {label(`adoption:${r.uid}`, ADOPTION_ADMIN_ACTIONS[String(r.status).toUpperCase()].label, "Saving…")}
                          </CButton>
                        ) : null}
                      </CTableDataCell>
                    </CTableRow>
                  )
                )}
              </CTableBody>
            </CTable>
          )}
        </>
      )}
    </CContainer>
  );
};

export default Oversight;
