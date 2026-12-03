import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import { CAlert, CBadge, CButton, CCard, CCardBody, CCol, CContainer, CRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { fetchMetrics } from "../../utils/Functions/Admin/metricsApi";

const fmt = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString());

/** /dashboard — admin overview (agents land on their work queue instead). */
const Dashboard = () => {
  const session = useOutletContext();
  return session?.isAdmin === false ? <Navigate to="/dashboard/pet-services/queue" replace /> : <AdminOverview />;
};

/** Admin overview: counts per area, items needing attention first. */
const AdminOverview = () => {
  const [state, setState] = useState(null); // { cards, generatedAt } | { unavailable } | { error }
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setState(await fetchMetrics());
    } catch (err) {
      setState({ error: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <CContainer fluid className="py-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">Overview</h4>
        <div className="d-flex align-items-center gap-2">
          {state?.generatedAt ? <span className="small text-medium-emphasis">as of {new Date(state.generatedAt).toLocaleTimeString()}</span> : null}
          <CButton size="sm" color="secondary" variant="outline" onClick={load} disabled={loading}>
            Refresh
          </CButton>
        </div>
      </div>
      {loading && !state ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : null}
      {state?.unavailable ? <CAlert color="info">{state.unavailable}</CAlert> : null}
      {state?.error ? <CAlert color="danger">{state.error}</CAlert> : null}
      {state?.cards ? (
        <CRow xs={{ cols: 1 }} sm={{ cols: 2 }} lg={{ cols: 3 }} xl={{ cols: 4 }} className="g-3">
          {state.cards.map((card) => (
            <CCol key={card.key}>
              <CCard className={`h-100${card.attentionValue ? " border-warning" : ""}`}>
                <CCardBody>
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <strong>{card.label}</strong>
                    {card.attentionValue ? <CBadge color="warning">{fmt(card.attentionValue)} need attention</CBadge> : null}
                  </div>
                  <div className="d-flex flex-wrap gap-3">
                    {card.items.map((item) => (
                      <div key={item.key}>
                        <div className="fs-4 fw-semibold">{fmt(item.value)}</div>
                        <div className="small text-medium-emphasis">{item.label}</div>
                      </div>
                    ))}
                  </div>
                  {card.link ? (
                    <Link className="small d-inline-block mt-2 py-1" style={{ minHeight: 24 }} to={card.link} aria-label={`Open ${card.label}`}>
                      Open →
                    </Link>
                  ) : null}
                </CCardBody>
              </CCard>
            </CCol>
          ))}
        </CRow>
      ) : null}
    </CContainer>
  );
};

export default Dashboard;
