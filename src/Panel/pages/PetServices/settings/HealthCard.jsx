import React, { useCallback, useEffect, useState } from "react";
import { CBadge, CButton, CCard, CCardBody, CCardHeader } from "@coreui/react";
import { getPetServicesHealth } from "../../../../utils/Functions/PetServices/petServicesApi";

/** Go-live readiness from getPetServicesHealth: { ready, checks: [{ name, ok, detail }] }. */
const HealthCard = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setHealth(await getPetServicesHealth());
    } catch (err) {
      setHealth({ error: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <CCard className="mb-3">
      <CCardHeader className="d-flex justify-content-between align-items-center">
        <span>
          Readiness{" "}
          {health && !health.error ? <CBadge color={health.ready ? "success" : "danger"}>{health.ready ? "Ready" : "Not ready"}</CBadge> : null}
        </span>
        <CButton size="sm" color="secondary" variant="outline" disabled={loading} onClick={load}>
          {loading ? "Checking…" : "Check again"}
        </CButton>
      </CCardHeader>
      <CCardBody>
        {health?.error ? <div className="text-danger small">{health.error}</div> : null}
        {!health && loading ? <div className="small text-medium-emphasis">Checking…</div> : null}
        {(health?.checks || []).length ? (
          <ul className="list-unstyled mb-0">
            {health.checks.map((c) => (
              <li key={c.name} className="small mb-1">
                <CBadge color={c.ok ? "success" : "danger"} className="me-2" style={{ fontSize: "0.75rem" }}>
                  {c.ok ? "OK" : "Fix"}
                </CBadge>
                <strong>{c.name}</strong> — {c.detail}
              </li>
            ))}
          </ul>
        ) : null}
      </CCardBody>
    </CCard>
  );
};

export default HealthCard;
