import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CAlert, CBadge, CButton, CCard, CCardBody, CCardHeader, CCol, CContainer, CFormCheck, CFormInput, CRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { loadSupportView } from "../../utils/Functions/Admin/supportViewApi";

const formatDate = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleString() : "—");

const Section = ({ title, data, empty, render }) => (
  <CCard className="mb-3">
    <CCardHeader>
      <strong>{title}</strong> <span className="text-medium-emphasis small">({data.rows.length})</span>
    </CCardHeader>
    <CCardBody className="small">
      {data.error ? <div className="text-danger">{data.error}</div> : null}
      {!data.error && data.rows.length === 0 ? <div className="text-medium-emphasis">{empty}</div> : null}
      {data.rows.map(render)}
    </CCardBody>
  </CCard>
);

/**
 * /dashboard/support-view?username= — read-only view of a user's data as they see it (backend sandbox mode, admin-only,
 * audited in the activity log). Requires an explicit confirmation before anything is loaded.
 */
const SupportView = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [userName, setUserName] = useState(new URLSearchParams(location.search).get("username") || "");
  const [acknowledged, setAcknowledged] = useState(false);
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(false);

  const open = async (e) => {
    e.preventDefault();
    if (!userName.trim() || !acknowledged) return;
    setLoading(true);
    setView(null);
    try {
      setView({ userName: userName.trim(), ...(await loadSupportView(userName.trim())) });
    } finally {
      setLoading(false);
    }
  };

  const profile = view?.profile.rows[0];

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h4 className="mb-0">Support view</h4>
        <CButton color="secondary" variant="outline" size="sm" onClick={() => navigate(-1)}>
          ← Back
        </CButton>
      </div>
      <CAlert color="warning" className="small">
        Shows a user's own data exactly as the app returns it to them. Read-only. Every request is recorded in the activity log under your admin account.
      </CAlert>
      <form onSubmit={open} className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <CFormInput style={{ maxWidth: 320 }} aria-label="userName" placeholder="userName" value={userName} onChange={(e) => { setUserName(e.target.value); setAcknowledged(false); }} />
        <CFormCheck id="sv-ack" className="d-flex align-items-center gap-2" style={{ width: "1.5rem", height: "1.5rem", marginTop: 0, flexShrink: 0 }} label="I have a support reason to view this user's data" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
        <CButton type="submit" color="primary" disabled={!userName.trim() || !acknowledged || loading}>
          {loading ? "Loading…" : "Open"}
        </CButton>
      </form>
      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : null}
      {view?.notFound ? (
        // A failed profile read (permissions, network) is not the same as "no such user" — say which it was.
        <CAlert color="danger">{view.profile?.error ? `Couldn't load “${view.userName}”: ${view.profile.error}` : `No user with userName “${view.userName}”.`}</CAlert>
      ) : null}
      {view && !view.notFound ? (
        <>
          <CCard className="mb-3">
            <CCardBody>
              <h5 className="mb-1">
                {[profile.firstName, profile.lastName].filter(Boolean).join(" ") || view.userName} {profile.verified ? <CBadge color="success">verified</CBadge> : null}
              </h5>
              <div className="small text-medium-emphasis">
                {view.userName} · {[profile.location?.city, profile.location?.state].filter(Boolean).join(", ") || "no location"} · joined {formatDate(profile.crdt)}
              </div>
            </CCardBody>
          </CCard>
          <CRow>
            <CCol lg={6}>
              <Section title="Pets" data={view.pets} empty="No pets." render={(p) => <div key={p.uid}>{p.name || "—"} · {[p.petType, p.breed].filter(Boolean).join(" · ")} {p.matchingDiscoveryEnabled ? "· in matching" : ""}{p.availableForAdoption ? " · up for adoption" : ""}</div>} />
              <Section title="Bookings made" data={view.bookingsMade} empty="No bookings." render={(b) => <div key={b.uid}>{formatDate(b.bookingDate)} · {b.serviceType} · <CBadge color="secondary">{b.bookingStatus || b.status || "—"}</CBadge></div>} />
              <Section title="Bookings received (as provider)" data={view.bookingsReceived} empty="None." render={(b) => <div key={b.uid}>{formatDate(b.bookingDate)} · {b.serviceType} from {b.userName} · <CBadge color="secondary">{b.bookingStatus || b.status || "—"}</CBadge></div>} />
            </CCol>
            <CCol lg={6}>
              <Section title="Business listings" data={view.listings} empty="No listings." render={(l) => <div key={l.uid}>{l.type}: {l.name} {l.verified ? <CBadge color="success">verified</CBadge> : <CBadge color="warning">unverified</CBadge>}</div>} />
              <Section title="Lost & Found reports" data={view.lostFound} empty="No reports." render={(r) => <div key={r.uid}><CBadge color="secondary">{r.status}</CBadge> {r.name || r.petType || "Pet"} · {formatDate(r.reportedAt)}</div>} />
              <Section title="Notification inbox (latest 20)" data={view.inbox} empty="Inbox empty." render={(n) => <div key={n.notificationId || n.id}>{n.isRead ? "" : "● "}<strong>{n.title}</strong> — {n.body} <span className="text-medium-emphasis">{formatDate(Date.parse(n.createdAt))}</span></div>} />
            </CCol>
          </CRow>
        </>
      ) : null}
    </CContainer>
  );
};

export default SupportView;
