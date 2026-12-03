import React, { useEffect, useState } from "react";
import { CButton, CCol, CFormInput, CModal, CModalBody, CModalFooter, CModalHeader, CModalTitle, CRow } from "@coreui/react";
import { listDocumentRequirements, uploadPolicyDocument } from "../../../../utils/Functions/PetServices/petServicesApi";
import { buildPolicy, formatMoney, toLocalDate } from "../../../../utils/Functions/PetServices/petServicesRules";

/**
 * Issue the policy: policy details + the POLICY_ISSUANCE documents. Each file is uploaded through its own 5-minute
 * signed link (createPolicyUploadUrl), then issueInsurancePolicy gets the storage paths. onIssue(policy, documents).
 */
const IssuePolicyForm = ({ visible, application, quote, onIssue, onClose }) => {
  const [requirements, setRequirements] = useState(null);
  const [form, setForm] = useState({ policyNumber: "", startDate: "", endDate: "" });
  const [files, setFiles] = useState({});
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  useEffect(() => {
    if (!visible) return;
    setForm({ policyNumber: "", startDate: toLocalDate(), endDate: "" });
    setFiles({});
    setError("");
    setProgress("");
    listDocumentRequirements("POLICY_ISSUANCE")
      .then(setRequirements)
      .catch((err) => {
        setRequirements([]);
        setError(err.message);
      });
  }, [visible]);

  const busy = Boolean(progress);
  const set = (key, value) => setForm({ ...form, [key]: value });

  const submit = async () => {
    const built = buildPolicy(form, requirements || [], files);
    if (built.error) {
      setError(built.error);
      return;
    }
    setError("");
    try {
      const documents = [];
      for (const r of requirements || []) {
        for (const file of files[r.documentTypeCode] || []) {
          setProgress(`Uploading ${file.name}…`);
          documents.push({ documentTypeCode: r.documentTypeCode, storagePath: await uploadPolicyDocument(application.uid, r.documentTypeCode, file) });
        }
      }
      setProgress("Issuing the policy…");
      await onIssue(built.policy, documents);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress("");
    }
  };

  return (
    <CModal visible={visible} onClose={busy ? undefined : onClose} size="lg">
      <CModalHeader>
        <CModalTitle>Issue policy</CModalTitle>
      </CModalHeader>
      <CModalBody>
        {quote ? (
          <p className="small">
            {quote.insurerName} · {quote.planName} · premium {formatMoney(quote.premium)} · sum insured {Number(quote.sumInsured).toLocaleString()}
          </p>
        ) : null}
        <CRow className="g-2 mb-3">
          <CCol md={4}>
            <CFormInput id="policy-policy-number" label="Policy number" maxLength={60} value={form.policyNumber} onChange={(e) => set("policyNumber", e.target.value)} />
          </CCol>
          <CCol md={4}>
            <CFormInput id="policy-start-date" type="date" label="Start date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
          </CCol>
          <CCol md={4}>
            <CFormInput id="policy-end-date" type="date" label="End date" min={form.startDate || undefined} value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
          </CCol>
        </CRow>
        {requirements === null ? <p className="small text-medium-emphasis">Loading document list…</p> : null}
        {requirements?.length === 0 ? <p className="small text-medium-emphasis">No policy documents are configured; the policy can be issued without files.</p> : null}
        {(requirements || []).map((r) => (
          <div key={r.documentTypeCode} className="mb-2">
            <CFormInput
              type="file"
              id={`policy-file-${r.documentTypeCode}`}
              label={`${r.label || r.documentTypeCode}${r.required ? " (required)" : " (optional)"}`}
              text={`${(r.allowedMimeTypes || []).join(", ")}${r.maxSizeMB ? ` · up to ${r.maxSizeMB} MB` : ""}${r.maxFiles > 1 ? ` · up to ${r.maxFiles} files` : ""}`}
              accept={(r.allowedMimeTypes || []).join(",")}
              multiple={r.maxFiles > 1}
              disabled={busy}
              onChange={(e) => setFiles({ ...files, [r.documentTypeCode]: Array.from(e.target.files || []) })}
            />
          </div>
        ))}
        {progress ? <div className="small text-primary">{progress}</div> : null}
        {error ? (
          <div className="text-danger small mt-2" role="alert">
            {error}
          </div>
        ) : null}
      </CModalBody>
      <CModalFooter>
        <CButton color="secondary" variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </CButton>
        <CButton color="success" disabled={busy || requirements === null} onClick={submit}>
          {busy ? "Working…" : "Upload and issue"}
        </CButton>
      </CModalFooter>
    </CModal>
  );
};

export default IssuePolicyForm;
