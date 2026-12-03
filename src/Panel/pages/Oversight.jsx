import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CBadge, CButton, CContainer, CNav, CNavItem, CNavLink, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { LF_STATUSES, countBy, loadAdoptionRequests, loadClaims, loadLostFoundReports, removeLostFoundReport } from "../../utils/Functions/Admin/oversightApi";

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleDateString() : "—");
const STATUS_COLOR = { LOST: "danger", FOUND: "info", REUNITED: "success", RESOLVED: "secondary", PENDING: "warning", ACCEPTED: "success", REJECTED: "secondary", WITHDRAWN: "secondary" };
const Status = ({ value }) => <CBadge color={STATUS_COLOR[String(value).toUpperCase()] || "dark"}>{value || "—"}</CBadge>;

const TABS = [
  ["reports", "Lost & Found reports", loadLostFoundReports],
  ["claims", "Found-pet claims", loadClaims],
  ["adoption", "Adoption requests", loadAdoptionRequests],
];

/** /dashboard/oversight — admin view of L&F reports (with spam removal), claims and adoption requests. */
const Oversight = () => {
  const [tab, setTab] = useState("reports");
  const [loaded, setLoaded] = useState(null); // { tab, rows, unavailable? }
  const [status, setStatus] = useState("ALL");
  const [busy, setBusy] = useState("");
  // Rows belong to the tab they were loaded for — never render one tab's rows with another tab's columns.
  const data = loaded && loaded.tab === tab ? loaded : null;

  const load = useCallback(async () => {
    setLoaded(null);
    try {
      const loader = TABS.find(([key]) => key === tab)[2];
      setLoaded({ tab, ...(await loader()) });
    } catch (err) {
      toast.error(err.message || "We couldn't load this list.");
      setLoaded({ tab, rows: [] });
    }
  }, [tab]);

  useEffect(() => {
    setStatus("ALL");
    load();
  }, [load]);

  const counts = useMemo(() => countBy(data?.rows, "status"), [data]);
  const statuses = tab === "reports" ? LF_STATUSES : Object.keys(counts);
  const rows = useMemo(() => (data?.rows || []).filter((r) => status === "ALL" || String(r.status).toUpperCase() === status), [data, status]);

  const remove = async (report) => {
    if (!window.confirm(`Delete this ${String(report.status).toLowerCase()} report permanently?`)) return;
    setBusy(report.uid);
    try {
      await removeLostFoundReport(report.uid);
      toast.success("Report deleted.");
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <CContainer fluid className="py-3">
      <h4>Oversight</h4>
      <CNav variant="tabs" className="mb-3" role="tablist">
        {TABS.map(([key, label]) => (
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
          <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter by status">
            {["ALL", ...statuses].map((s) => (
              <CButton key={s} size="sm" color="secondary" variant={status === s ? undefined : "outline"} aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === "ALL" ? "All" : s} ({s === "ALL" ? data.rows.length : counts[s] || 0})
              </CButton>
            ))}
          </div>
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
                ) : tab === "claims" ? (
                  <CTableRow>
                    <CTableHeaderCell>Created</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Claimant</CTableHeaderCell>
                    <CTableHeaderCell>Finder</CTableHeaderCell>
                    <CTableHeaderCell>Message</CTableHeaderCell>
                    <CTableHeaderCell>Found report</CTableHeaderCell>
                  </CTableRow>
                ) : (
                  <CTableRow>
                    <CTableHeaderCell>Updated</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Adopter</CTableHeaderCell>
                    <CTableHeaderCell>Owner</CTableHeaderCell>
                    <CTableHeaderCell>Pet</CTableHeaderCell>
                    <CTableHeaderCell>Message</CTableHeaderCell>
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
                        <CButton size="sm" color="danger" variant="outline" disabled={Boolean(busy)} onClick={() => remove(r)}>
                          {busy === r.uid ? "Deleting…" : "Delete"}
                        </CButton>
                      </CTableDataCell>
                    </CTableRow>
                  ) : tab === "claims" ? (
                    <CTableRow key={r._id}>
                      <CTableDataCell>{formatDate(r.createdAt)}</CTableDataCell>
                      <CTableDataCell>
                        <Status value={r.status} />
                      </CTableDataCell>
                      <CTableDataCell className="small">{r.requestedBy || "—"}</CTableDataCell>
                      <CTableDataCell className="small">{r.finderUserId || "—"}</CTableDataCell>
                      <CTableDataCell className="small">{r.message || "—"}</CTableDataCell>
                      <CTableDataCell>
                        {r.foundReportId ? (
                          <a href={`/lost-found/${encodeURIComponent(r.foundReportId)}`} target="_blank" rel="noreferrer">
                            Open
                          </a>
                        ) : (
                          "—"
                        )}
                      </CTableDataCell>
                    </CTableRow>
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
