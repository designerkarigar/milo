import React, { useState } from "react";
import {
  CButton,
  CCol,
  CFormCheck,
  CFormInput,
  CFormSelect,
  CFormTextarea,
  CModal,
  CModalBody,
  CModalFooter,
  CModalHeader,
  CModalTitle,
  CRow,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from "@coreui/react";
import { toast } from "react-toastify";
import StatusBadge from "../components/StatusBadge";
import { saveDocumentType } from "../../../../utils/Functions/PetServices/petServicesApi";
import { COMMON_MIME_TYPES, DOCUMENT_SCOPES, buildDocumentType } from "../../../../utils/Functions/PetServices/petServicesRules";

const EMPTY = { code: "", label: "", description: "", scope: "PET", allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"], maxSizeMB: 5, maxFiles: 1, maxAgeDays: "", sortOrder: 0, status: "ACTIVE" };
const toForm = (t) => ({ ...EMPTY, ...t, description: t.description || "", maxAgeDays: t.maxAgeDays ?? "", sortOrder: t.sortOrder ?? 0 });

/** Document catalog. Types are never deleted (records keep their codes): deactivate instead. */
const DocumentTypesAdmin = ({ types, onChanged }) => {
  const [form, setForm] = useState(null); // { ...fields, isNew }
  const [extraMime, setExtraMime] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key, value) => setForm({ ...form, [key]: value });
  const toggleMime = (mime) => set("allowedMimeTypes", form.allowedMimeTypes.includes(mime) ? form.allowedMimeTypes.filter((m) => m !== mime) : [...form.allowedMimeTypes, mime]);

  const save = async () => {
    const built = buildDocumentType(form);
    if (built.error) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveDocumentType(built.body);
      toast.success(form.isNew ? "Document type created." : "Document type saved.");
      setForm(null);
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (type, status) => {
    try {
      await saveDocumentType({ code: type.code, status });
      toast.success(status === "ACTIVE" ? "Activated." : "Deactivated. It is no longer offered or required anywhere.");
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const mimeChoices = [...new Set([...COMMON_MIME_TYPES, ...(form?.allowedMimeTypes || [])])];

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="small text-medium-emphasis">What each document is and which files are accepted. Which process needs which document is set under Requirements.</span>
        <CButton
          size="sm"
          color="primary"
          onClick={() => {
            setError("");
            setForm({ ...EMPTY, isNew: true });
          }}
        >
          New document type
        </CButton>
      </div>
      <CTable small responsive hover className="align-middle bg-white">
        <CTableHead>
          <CTableRow>
            <CTableHeaderCell>Document</CTableHeaderCell>
            <CTableHeaderCell>About</CTableHeaderCell>
            <CTableHeaderCell>Files</CTableHeaderCell>
            <CTableHeaderCell>Max age</CTableHeaderCell>
            <CTableHeaderCell>Status</CTableHeaderCell>
            <CTableHeaderCell />
          </CTableRow>
        </CTableHead>
        <CTableBody>
          {types.map((t) => (
            <CTableRow key={t.code}>
              <CTableDataCell>
                {t.label}
                <div className="small text-medium-emphasis">{t.code}</div>
              </CTableDataCell>
              <CTableDataCell className="small">{t.scope === "OWNER" ? "Owner" : "Pet"}</CTableDataCell>
              <CTableDataCell className="small">
                {(t.allowedMimeTypes || []).join(", ")}
                <div className="text-medium-emphasis">
                  up to {t.maxSizeMB} MB · {t.maxFiles || 1} file(s)
                </div>
              </CTableDataCell>
              <CTableDataCell className="small">{t.maxAgeDays ? `${t.maxAgeDays} days` : "—"}</CTableDataCell>
              <CTableDataCell>
                <StatusBadge status={t.status} />
              </CTableDataCell>
              <CTableDataCell className="text-end text-nowrap">
                <CButton
                  size="sm"
                  color="primary"
                  variant="outline"
                  className="me-1"
                  onClick={() => {
                    setError("");
                    setForm(toForm(t));
                  }}
                >
                  Edit
                </CButton>
                <CButton size="sm" color="secondary" variant="outline" onClick={() => setStatus(t, t.status === "INACTIVE" ? "ACTIVE" : "INACTIVE")}>
                  {t.status === "INACTIVE" ? "Activate" : "Deactivate"}
                </CButton>
              </CTableDataCell>
            </CTableRow>
          ))}
        </CTableBody>
      </CTable>

      <CModal visible={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} size="lg">
        <CModalHeader>
          <CModalTitle>{form?.isNew ? "New document type" : `Edit ${form?.code}`}</CModalTitle>
        </CModalHeader>
        {form ? (
          <CModalBody>
            <CRow className="g-2">
              <CCol md={5}>
                <CFormInput id="doctype-code" label="Code" disabled={!form.isNew} placeholder="OWNER_AADHAAR" value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} />
              </CCol>
              <CCol md={7}>
                <CFormInput id="doctype-label" label="Label" maxLength={120} value={form.label} onChange={(e) => set("label", e.target.value)} />
              </CCol>
              <CCol xs={12}>
                <CFormTextarea id="doctype-description" label="Description (shown to owners, optional)" rows={2} maxLength={1000} value={form.description} onChange={(e) => set("description", e.target.value)} />
              </CCol>
              <CCol md={4}>
                <CFormSelect id="doctype-about" label="About" value={form.scope} onChange={(e) => set("scope", e.target.value)}>
                  {DOCUMENT_SCOPES.map((s) => (
                    <option key={s} value={s}>
                      {s === "OWNER" ? "The owner (same for every pet)" : "One pet"}
                    </option>
                  ))}
                </CFormSelect>
              </CCol>
              <CCol md={2}>
                <CFormInput id="doctype-max-mb" type="number" min="0.1" max="25" step="0.1" label="Max MB" value={form.maxSizeMB} onChange={(e) => set("maxSizeMB", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="doctype-max-files" type="number" min="1" max="20" label="Max files" value={form.maxFiles} onChange={(e) => set("maxFiles", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="doctype-max-age" type="number" min="1" max="3650" label="Max age (days)" placeholder="none" value={form.maxAgeDays} onChange={(e) => set("maxAgeDays", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="doctype-sort-order" type="number" label="Sort order" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </CCol>
              <CCol xs={12}>
                <div className="small mb-1">Allowed file types</div>
                <div className="d-flex flex-wrap gap-3">
                  {mimeChoices.map((m) => (
                    <CFormCheck key={m} id={`mime-${m}`} label={m} checked={form.allowedMimeTypes.includes(m)} onChange={() => toggleMime(m)} />
                  ))}
                </div>
                <div className="d-flex gap-2 mt-2" style={{ maxWidth: 360 }}>
                  <CFormInput id="doctype-other-file-type" size="sm" placeholder="other type, e.g. image/tiff" aria-label="Other file type" value={extraMime} onChange={(e) => setExtraMime(e.target.value.trim().toLowerCase())} />
                  <CButton
                    size="sm"
                    color="secondary"
                    variant="outline"
                    disabled={!/^[a-z]+\/[a-z0-9.+-]+$/.test(extraMime)}
                    onClick={() => {
                      set("allowedMimeTypes", [...new Set([...form.allowedMimeTypes, extraMime])]);
                      setExtraMime("");
                    }}
                  >
                    Add
                  </CButton>
                </div>
              </CCol>
              <CCol md={4}>
                <CFormSelect id="doctype-status" label="Status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </CFormSelect>
              </CCol>
            </CRow>
            {error ? (
              <div className="text-danger small mt-2" role="alert">
                {error}
              </div>
            ) : null}
          </CModalBody>
        ) : null}
        <CModalFooter>
          <CButton color="secondary" variant="outline" disabled={busy} onClick={() => setForm(null)}>
            Cancel
          </CButton>
          <CButton color="primary" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </CButton>
        </CModalFooter>
      </CModal>
    </>
  );
};

export default DocumentTypesAdmin;
