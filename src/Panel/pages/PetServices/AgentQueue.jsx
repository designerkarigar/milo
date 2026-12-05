import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import {
  CBadge,
  CButton,
  CCard,
  CCardBody,
  CCol,
  CContainer,
  CFormInput,
  CFormSelect,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CNav,
  CNavItem,
  CNavLink,
  CRow,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import StatusBadge from "./components/StatusBadge";
import {
  ENTITY_TYPES,
  assignWorkItem,
  claimWorkItem,
  getAgentQueueStats,
  listInsuranceApplications,
  listPetRegistrations,
  releaseWorkItem,
} from "../../../utils/Functions/PetServices/petServicesApi";
import {
  APPLICATION_OPEN_STATUSES,
  APPLICATION_STATUSES,
  REGISTRATION_OPEN_STATUSES,
  REGISTRATION_STATUSES,
  canClaim,
  canRelease,
  formatDateTime,
  statusStyle,
} from "../../../utils/Functions/PetServices/petServicesRules";

const PAGE_SIZE = 20;
const TABS = {
  registrations: {
    label: "Registration certificates",
    entityType: ENTITY_TYPES.REGISTRATION,
    load: listPetRegistrations,
    statuses: REGISTRATION_STATUSES,
    openStatuses: REGISTRATION_OPEN_STATUSES,
    defaultStatus: "PENDING_VERIFICATION",
    detail: (uid) => `/dashboard/pet-services/registration?uid=${encodeURIComponent(uid)}`,
  },
  applications: {
    label: "Insurance applications",
    entityType: ENTITY_TYPES.APPLICATION,
    load: listInsuranceApplications,
    statuses: APPLICATION_STATUSES.filter((s) => s !== "DRAFT"),
    openStatuses: APPLICATION_OPEN_STATUSES,
    defaultStatus: "", // backend: every status except drafts
    detail: (uid) => `/dashboard/pet-services/application?uid=${encodeURIComponent(uid)}`,
  },
};
const SCOPES = [
  ["unassigned", "Unassigned"],
  ["mine", "Mine"],
  ["all", "All"],
];

const StatCard = ({ title, stats }) => (
  <CCard className="h-100" role="region" aria-label={`${title} counters`}>
    <CCardBody>
      <strong>{title}</strong>
      {stats ? (
        <div className="d-flex flex-wrap gap-3 mt-2">
          <div>
            <div className="fs-4 fw-semibold">{stats.unassigned}</div>
            <div className="small text-medium-emphasis">Unassigned</div>
          </div>
          <div>
            <div className="fs-4 fw-semibold">{stats.mine}</div>
            <div className="small text-medium-emphasis">Mine</div>
          </div>
          {Object.entries(stats.byStatus || {}).map(([status, count]) => (
            <div key={status}>
              <div className="fs-4 fw-semibold">{count}</div>
              <div className="small text-medium-emphasis">{statusStyle(status).label}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="small text-medium-emphasis mt-2">—</div>
      )}
    </CCardBody>
  </CCard>
);

/** /dashboard/pet-services/queue — agents claim and work registration certificates and insurance applications. */
const AgentQueue = () => {
  const session = useOutletContext();
  const me = session?.userName;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabKey = TABS[params.get("tab")] ? params.get("tab") : "registrations";
  const tab = TABS[tabKey];
  const [scope, setScope] = useState("unassigned");
  const [status, setStatus] = useState(tab.defaultStatus);
  const [pageNo, setPageNo] = useState(0);
  const [rows, setRows] = useState(null);
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState("");
  const [assignFor, setAssignFor] = useState(null);
  const [agentName, setAgentName] = useState("");

  const loadStats = useCallback(async () => {
    try {
      setStats(await getAgentQueueStats());
    } catch (err) {
      toast.error(err.message);
    }
  }, []);

  const latestRequest = useRef(0);
  // `silent`: refresh after an action — keep the current rows on screen instead of showing the loader.
  const loadRows = useCallback(async ({ silent = false } = {}) => {
    const request = ++latestRequest.current; // a slower, older reply must not overwrite the current filter's rows
    if (!silent) setRows(null);
    try {
      const list = await tab.load({ scope, me, status, pageNo, pageSize: PAGE_SIZE });
      if (request === latestRequest.current) setRows(list);
    } catch (err) {
      if (request !== latestRequest.current) return;
      toast.error(err.message);
      setRows([]);
    }
  }, [tab, scope, me, status, pageNo]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);
  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const switchTab = (key) => {
    setParams({ tab: key });
    setStatus(TABS[key].defaultStatus);
    setPageNo(0);
  };

  const run = async (uid, work, success) => {
    setBusy(uid);
    try {
      await work();
      toast.success(success);
      await Promise.all([loadRows({ silent: true }), loadStats()]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  };

  const claimAndOpen = async (row) => {
    setBusy(row.uid);
    try {
      await claimWorkItem(tab.entityType, row.uid);
      navigate(tab.detail(row.uid));
    } catch (err) {
      toast.error(err.message);
      setBusy("");
      loadRows({ silent: true });
    }
  };

  const submitAssign = () => {
    const row = assignFor;
    if (!agentName.trim()) return;
    setAssignFor(null);
    run(row.uid, () => assignWorkItem(tab.entityType, row.uid, agentName), `Assigned to ${agentName.trim()}.`);
  };

  return (
    <CContainer fluid className="py-3">
      <h4 className="mb-3">Work queue</h4>
      <CRow xs={{ cols: 1 }} md={{ cols: 2 }} className="g-3 mb-3">
        <CCol>
          <StatCard title="Registration certificates" stats={stats?.PET_REGISTRATION} />
        </CCol>
        <CCol>
          <StatCard title="Insurance applications" stats={stats?.INSURANCE_APPLICATION} />
        </CCol>
      </CRow>

      <CNav variant="tabs" className="mb-3" role="tablist">
        {Object.entries(TABS).map(([key, t]) => (
          <CNavItem key={key}>
            <CNavLink
              component="button"
              type="button"
              active={tabKey === key}
              role="tab"
              aria-selected={tabKey === key}
              onClick={() => switchTab(key)}
            >
              {t.label}
            </CNavLink>
          </CNavItem>
        ))}
      </CNav>

      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        {SCOPES.map(([key, label]) => (
          <CButton
            key={key}
            size="sm"
            color="secondary"
            variant={scope === key ? undefined : "outline"}
            aria-pressed={scope === key}
            onClick={() => {
              setScope(key);
              setPageNo(0);
            }}
          >
            {label}
          </CButton>
        ))}
        <CFormSelect
          size="sm"
          style={{ maxWidth: 240 }}
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPageNo(0);
          }}
        >
          <option value="">{tabKey === "applications" ? "Any status (not drafts)" : "Any status"}</option>
          {tab.statuses.map((s) => (
            <option key={s} value={s}>
              {statusStyle(s).label}
            </option>
          ))}
        </CFormSelect>
        <CButton size="sm" color="secondary" variant="outline" onClick={() => Promise.all([loadRows(), loadStats()])}>
          Refresh
        </CButton>
        <span className="small text-medium-emphasis">Oldest activity first</span>
      </div>

      {rows === null ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-medium-emphasis">Nothing here.</p>
      ) : (
        <CTable small responsive hover className="align-middle bg-white">
          <CTableHead>
            <CTableRow>
              <CTableHeaderCell>Pet</CTableHeaderCell>
              <CTableHeaderCell>Owner</CTableHeaderCell>
              <CTableHeaderCell>Status</CTableHeaderCell>
              <CTableHeaderCell>Assigned to</CTableHeaderCell>
              <CTableHeaderCell>Last activity</CTableHeaderCell>
              <CTableHeaderCell />
            </CTableRow>
          </CTableHead>
          <CTableBody>
            {rows.map((row) => (
              <CTableRow key={row.uid}>
                <CTableDataCell>
                  {row.petName || row.petId}
                  {(row.flags || []).map((flag) => (
                    <CBadge key={flag} color="danger" className="ms-2">
                      {flag === "DUPLICATE_REGISTRATION_NUMBER" ? "Duplicate number" : flag}
                    </CBadge>
                  ))}
                </CTableDataCell>
                <CTableDataCell className="small">{row.userName}</CTableDataCell>
                <CTableDataCell>
                  <StatusBadge status={row.status} />
                </CTableDataCell>
                <CTableDataCell className="small">{row.assignedTo ? (row.assignedTo === me ? "Me" : row.assignedTo) : "—"}</CTableDataCell>
                <CTableDataCell className="small">{formatDateTime(row.lastActivityAt)}</CTableDataCell>
                <CTableDataCell className="text-end text-nowrap">
                  <CButton size="sm" color="primary" variant="outline" className="me-1" onClick={() => navigate(tab.detail(row.uid))}>
                    Open
                  </CButton>
                  {canClaim(row, tab.openStatuses) ? (
                    <CButton size="sm" color="primary" className="me-1" disabled={Boolean(busy)} onClick={() => claimAndOpen(row)}>
                      Claim
                    </CButton>
                  ) : null}
                  {tab.openStatuses.includes(row.status) && canRelease(row, me, session?.role) ? (
                    <CButton size="sm" color="secondary" variant="outline" className="me-1" disabled={Boolean(busy)} onClick={() => run(row.uid, () => releaseWorkItem(tab.entityType, row.uid), "Released to the queue.")}>
                      Release
                    </CButton>
                  ) : null}
                  {session?.isAdmin && tab.openStatuses.includes(row.status) ? (
                    <CButton
                      size="sm"
                      color="secondary"
                      variant="outline"
                      disabled={Boolean(busy)}
                      onClick={() => {
                        setAgentName("");
                        setAssignFor(row);
                      }}
                    >
                      Assign
                    </CButton>
                  ) : null}
                </CTableDataCell>
              </CTableRow>
            ))}
          </CTableBody>
        </CTable>
      )}

      <div className="d-flex gap-2 align-items-center">
        <CButton size="sm" color="secondary" variant="outline" disabled={pageNo === 0 || rows === null} onClick={() => setPageNo((p) => p - 1)}>
          Previous
        </CButton>
        <span className="small">Page {pageNo + 1}</span>
        <CButton size="sm" color="secondary" variant="outline" disabled={rows === null || rows.length < PAGE_SIZE} onClick={() => setPageNo((p) => p + 1)}>
          Next
        </CButton>
      </div>

      <CModal visible={Boolean(assignFor)} onClose={() => setAssignFor(null)} alignment="center">
        <CModalHeader>
          <CModalTitle>Assign to an agent</CModalTitle>
        </CModalHeader>
        <CModalBody>
          <p className="small">
            {assignFor?.petName || assignFor?.petId} — the agent's Milo user name (e.g. <code>anil-milo-…</code>).
          </p>
          <CFormInput aria-label="Agent user name" placeholder="Agent user name" value={agentName} onChange={(e) => setAgentName(e.target.value)} />
        </CModalBody>
        <CModalFooter>
          <CButton color="secondary" variant="outline" onClick={() => setAssignFor(null)}>
            Cancel
          </CButton>
          <CButton color="primary" disabled={!agentName.trim()} onClick={submitAssign}>
            Assign
          </CButton>
        </CModalFooter>
      </CModal>
    </CContainer>
  );
};

export default AgentQueue;
