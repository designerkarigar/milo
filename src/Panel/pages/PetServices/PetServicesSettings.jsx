import React, { useCallback, useEffect, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { CAlert, CContainer, CNav, CNavItem, CNavLink } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import HealthCard from "./settings/HealthCard";
import DocumentTypesAdmin from "./settings/DocumentTypesAdmin";
import RequirementsAdmin from "./settings/RequirementsAdmin";
import AppointmentTypesAdmin from "./settings/AppointmentTypesAdmin";
import CentersAdmin from "./settings/CentersAdmin";
import { listAllAppointmentCenters, listAppointmentTypes, listDocumentTypes } from "../../../utils/Functions/PetServices/petServicesApi";

const TABS = [
  ["documents", "Document types"],
  ["requirements", "Requirements"],
  ["types", "Appointment types"],
  ["centers", "Centers"],
];

/** /dashboard/pet-services/settings — admins: readiness, document catalog, requirements, appointment types, centers. */
const PetServicesSettings = () => {
  const session = useOutletContext();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([key]) => key === params.get("tab")) ? params.get("tab") : "documents";
  const [config, setConfig] = useState(null); // { documentTypes, appointmentTypes, centers } | { error }

  const load = useCallback(async () => {
    try {
      const [documentTypes, appointmentTypes, centers] = await Promise.all([listDocumentTypes(), listAppointmentTypes(), listAllAppointmentCenters()]);
      setConfig({ documentTypes, appointmentTypes, centers });
    } catch (err) {
      setConfig({ error: err.message });
    }
  }, []);

  useEffect(() => {
    if (session?.isAdmin) load();
  }, [load, session]);

  if (!session?.isAdmin) {
    return (
      <CContainer fluid className="py-3">
        <CAlert color="warning">Pet services setup is for admins.</CAlert>
      </CContainer>
    );
  }

  return (
    <CContainer fluid className="py-3">
      <h4 className="mb-3">Pet services setup</h4>
      <HealthCard />
      <CNav variant="tabs" className="mb-3" role="tablist">
        {TABS.map(([key, label]) => (
          <CNavItem key={key}>
            <CNavLink
              component="button"
              type="button"
              active={tab === key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setParams({ tab: key })}
            >
              {label}
            </CNavLink>
          </CNavItem>
        ))}
      </CNav>
      {!config ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : config.error ? (
        <CAlert color="danger">{config.error}</CAlert>
      ) : (
        <>
          {tab === "documents" ? <DocumentTypesAdmin types={config.documentTypes} onChanged={load} /> : null}
          {tab === "requirements" ? <RequirementsAdmin types={config.documentTypes} /> : null}
          {tab === "types" ? <AppointmentTypesAdmin appointmentTypes={config.appointmentTypes} documentTypes={config.documentTypes} onChanged={load} /> : null}
          {tab === "centers" ? <CentersAdmin centers={config.centers} appointmentTypes={config.appointmentTypes} documentTypes={config.documentTypes} onChanged={load} /> : null}
        </>
      )}
    </CContainer>
  );
};

export default PetServicesSettings;
