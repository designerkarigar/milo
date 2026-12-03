import React, { useCallback, useEffect, useRef, useState } from "react";
import { CAlert, CButton, CFormSelect } from "@coreui/react";
import { toast } from "react-toastify";
import RequirementsListEditor, { toRequirementRows } from "./RequirementsListEditor";
import { getDocumentRequirementsSetting, isVersionConflict, saveDocumentRequirementsSetting } from "../../../../utils/Functions/PetServices/petServicesApi";
import { DOCUMENT_PROCESSES, buildRequirementList, formatDateTime } from "../../../../utils/Functions/PetServices/petServicesRules";

/**
 * Required documents per process (app setting DOCUMENT_REQUIREMENTS.<PROCESS>). Saves send the version that was loaded;
 * if another admin saved meanwhile the backend refuses, and the newer version is loaded and shown.
 */
const RequirementsAdmin = ({ types }) => {
  const [process, setProcess] = useState(DOCUMENT_PROCESSES[0].code);
  const [setting, setSetting] = useState(null); // { value, version, updatedBy, updatedAt }
  const [rows, setRows] = useState([]);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current; // switching process quickly must not show the previous process's list
    setSetting(null);
    try {
      const loaded = await getDocumentRequirementsSetting(process);
      if (request !== latestRequest.current) return;
      setSetting(loaded);
      setRows(toRequirementRows(loaded.value));
    } catch (err) {
      if (request !== latestRequest.current) return;
      toast.error(err.message);
      setSetting({ value: null, version: 0, error: err.message });
    }
  }, [process]);

  useEffect(() => {
    setConflict(false);
    load();
  }, [load]);

  const save = async () => {
    const built = buildRequirementList(rows);
    if (built.error) {
      toast.error(built.error);
      return;
    }
    setBusy(true);
    try {
      const saved = await saveDocumentRequirementsSetting(process, built.value, setting?.version ?? 0);
      setSetting(saved);
      setRows(toRequirementRows(saved.value));
      setConflict(false);
      toast.success(`Saved (version ${saved.version}).`);
    } catch (err) {
      if (isVersionConflict(err)) {
        setConflict(true);
        await load();
      } else {
        toast.error(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <CFormSelect style={{ maxWidth: 420 }} aria-label="Process" value={process} onChange={(e) => setProcess(e.target.value)}>
          {DOCUMENT_PROCESSES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.label}
            </option>
          ))}
        </CFormSelect>
        {setting && !setting.error ? (
          <span className="small text-medium-emphasis">
            {setting.version ? `Version ${setting.version}${setting.updatedBy ? `, saved by ${setting.updatedBy} ${formatDateTime(setting.updatedAt)}` : ""}` : "Not set yet"}
          </span>
        ) : null}
      </div>
      {conflict ? <CAlert color="warning">Another admin saved this list while you were editing. The newer version is loaded below; make your changes again.</CAlert> : null}
      {process === "APPOINTMENT_BOOKING" ? (
        <p className="small text-medium-emphasis">Default for every appointment type. An appointment type, or a center for one type, can override it.</p>
      ) : null}
      {setting === null ? (
        <p className="small text-medium-emphasis">Loading…</p>
      ) : (
        <>
          <RequirementsListEditor rows={rows} onChange={setRows} types={types} idPrefix={`req-${process}`} />
          <div className="mt-3 d-flex gap-2">
            <CButton color="primary" disabled={busy} onClick={save}>
              {busy ? "Saving…" : "Save list"}
            </CButton>
            <CButton color="secondary" variant="outline" disabled={busy} onClick={load}>
              Discard changes
            </CButton>
          </div>
        </>
      )}
    </>
  );
};

export default RequirementsAdmin;
