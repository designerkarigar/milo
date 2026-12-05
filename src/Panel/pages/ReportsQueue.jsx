import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CBadge, CButton, CCard, CCardBody, CCardHeader, CContainer, CFormInput, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import { REPORT_STATUS, categoryLabel, fetchAllReports, groupReportsByUser, statusOf, triageReport } from "../../utils/Functions/Admin/reportsAdminApi";
import { fetchUserDisplayNames } from "../../utils/Functions/Users/userDisplayNames";
import SuspendUserControl from "../components/SuspendUser/SuspendUserControl";

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleString() : "—");

/** /dashboard/reports — user reports grouped by the reported user; triage each report. */
const ReportsQueue = () => {
  const navigate = useNavigate();
  const [reports, setReports] = useState(null);
  const [names, setNames] = useState({});
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const list = await fetchAllReports();
      setReports(list);
      setNames(await fetchUserDisplayNames(list.flatMap((r) => [r.toUserName, r.fromUserName, r.reviewedBy])));
    } catch (err) {
      toast.error(err.message || "We couldn't load reports.");
      setReports([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => groupReportsByUser(reports || []).filter((g) => !onlyOpen || g.open > 0), [reports, onlyOpen]);
  const openTotal = useMemo(() => (reports || []).filter((r) => statusOf(r) === "OPEN").length, [reports]);

  const triage = async (report, status) => {
    setBusy(report.uid);
    try {
      await triageReport(report.uid, { status, adminNote: notes[report.uid] ?? report.adminNote });
      toast.success(`Report marked ${REPORT_STATUS[status].label.toLowerCase()}.`);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  if (reports === null) {
    return (
      <CContainer fluid className="d-flex justify-content-center align-items-center" style={{ height: "60vh" }}>
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">Reported users</h4>
        <div className="d-flex gap-2 align-items-center">
          <span className="text-medium-emphasis small">{openTotal} open report(s)</span>
          <CButton size="sm" color="secondary" variant={onlyOpen ? undefined : "outline"} aria-pressed={onlyOpen} onClick={() => setOnlyOpen((v) => !v)}>
            {onlyOpen ? "Showing open only" : "Showing all"}
          </CButton>
        </div>
      </div>
      {groups.length === 0 ? <p className="text-medium-emphasis">{onlyOpen ? "No open reports." : "No reports yet."}</p> : null}
      {groups.map((group) => (
        <CCard key={group.userName} className="mb-3">
          <CCardHeader className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <strong>{names[group.userName] || group.userName}</strong> <span className="text-medium-emphasis small">({group.userName})</span>{" "}
              {group.open ? <CBadge color="warning">{group.open} open</CBadge> : null} <CBadge color="dark">{group.total} total</CBadge>
              <div className="small text-medium-emphasis">
                {Object.entries(group.categories)
                  .map(([c, n]) => `${categoryLabel(c)} ×${n}`)
                  .join(" · ")}
              </div>
            </div>
            <div className="d-flex gap-2">
              <CButton size="sm" color="primary" variant="outline" onClick={() => navigate(`/dashboard/manage_user?username=${encodeURIComponent(group.userName)}`)}>
                Manage user
              </CButton>
              <SuspendUserControl size="sm" userName={group.userName} displayName={names[group.userName]} />
              <CButton size="sm" color="secondary" variant="outline" aria-expanded={expanded === group.userName} onClick={() => setExpanded(expanded === group.userName ? null : group.userName)}>
                {expanded === group.userName ? "Hide reports" : "Review reports"}
              </CButton>
            </div>
          </CCardHeader>
          {expanded === group.userName ? (
            <CCardBody>
              <CTable small responsive>
                <CTableHead>
                  <CTableRow>
                    <CTableHeaderCell>When</CTableHeaderCell>
                    <CTableHeaderCell>Reported by</CTableHeaderCell>
                    <CTableHeaderCell>What happened</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                    <CTableHeaderCell>Admin note</CTableHeaderCell>
                    <CTableHeaderCell />
                  </CTableRow>
                </CTableHead>
                <CTableBody>
                  {group.reports.map((r) => {
                    const status = statusOf(r);
                    return (
                      <CTableRow key={r.uid}>
                        <CTableDataCell className="small">{formatDate(r.reportedAt)}</CTableDataCell>
                        <CTableDataCell className="small">{names[r.fromUserName] || r.fromUserName || "—"}</CTableDataCell>
                        <CTableDataCell className="small">
                          <strong>{categoryLabel(r.category)}</strong>
                          {r.reason ? <div>{r.reason}</div> : null}
                        </CTableDataCell>
                        <CTableDataCell>
                          <CBadge color={REPORT_STATUS[status].color}>{REPORT_STATUS[status].label}</CBadge>
                          {r.reviewedBy ? <div className="small text-medium-emphasis">by {names[r.reviewedBy] || r.reviewedBy}</div> : null}
                        </CTableDataCell>
                        <CTableDataCell style={{ minWidth: 180 }}>
                          <CFormInput size="sm" aria-label={`Admin note for report ${r.uid}`} value={notes[r.uid] ?? r.adminNote ?? ""} maxLength={1000} onChange={(e) => setNotes({ ...notes, [r.uid]: e.target.value })} />
                        </CTableDataCell>
                        <CTableDataCell className="text-nowrap">
                          {status !== "ACTIONED" ? (
                            <CButton size="sm" color="success" variant="outline" disabled={Boolean(busy)} onClick={() => triage(r, "ACTIONED")} className="me-1">
                              Actioned
                            </CButton>
                          ) : null}
                          {status !== "DISMISSED" ? (
                            <CButton size="sm" color="secondary" variant="outline" disabled={Boolean(busy)} onClick={() => triage(r, "DISMISSED")} className="me-1">
                              Dismiss
                            </CButton>
                          ) : null}
                          {status !== "OPEN" ? (
                            <CButton size="sm" color="warning" variant="outline" disabled={Boolean(busy)} onClick={() => triage(r, "OPEN")}>
                              Reopen
                            </CButton>
                          ) : null}
                        </CTableDataCell>
                      </CTableRow>
                    );
                  })}
                </CTableBody>
              </CTable>
            </CCardBody>
          ) : null}
        </CCard>
      ))}
    </CContainer>
  );
};

export default ReportsQueue;
