import React, { useState } from "react";
import { getDocumentUrl, uploadPrivateDocument } from "../../utils/Functions/PetServices/ownerPetServicesApi";
import { documentsOfType, issuedAtFromDate, mimeLabel, todayYmd } from "../../utils/Functions/PetServices/ownerJourneyRules";

/** Opens one of the member's private documents through a 5-minute signed link (new tab). */
export const openPrivateDocument = async (storagePath, entityType, uid) => {
  // Open the tab first (inside the click) so pop-up blockers allow it; point it at the signed link once it arrives.
  const tab = window.open("", "_blank");
  try {
    const { url } = await getDocumentUrl(storagePath, entityType, uid);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
};

const fileLabel = (doc, index) => doc.fileName || `File ${index + 1}${doc.contentType ? ` (${mimeLabel(doc.contentType)})` : ""}`;

/**
 * Upload list for one process: one block per required/optional document type with its rules (types, size, max age),
 * the files attached so far (with the agent's verdict when a file was rejected), view / remove, and an uploader.
 * `documents` is the current reference list; `onChange(next)` receives the new one (the parent saves it).
 */
export const DocumentChecklist = ({ requirements, documents, onChange, process, petId, disabled = false, onError, lockedPaths = [] }) => {
  // Files the backend attaches by itself (e.g. the registration certificate on an insurance application): shown, not removable.
  const locked = new Set(lockedPaths);
  const [busyCode, setBusyCode] = useState("");
  const [dates, setDates] = useState({});

  const upload = async (requirement, file) => {
    if (!file) return;
    let issuedAt = null;
    if (requirement.maxAgeDays) {
      issuedAt = issuedAtFromDate(dates[requirement.documentTypeCode]);
      if (!issuedAt) {
        onError?.(`Enter the issue date of the ${requirement.label} first.`);
        return;
      }
    }
    setBusyCode(requirement.documentTypeCode);
    try {
      const reference = await uploadPrivateDocument({ file, requirement, process, petId, issuedAt });
      await onChange([...(documents || []), reference]);
    } catch (err) {
      onError?.(err.message || "Upload failed. Try again.");
    } finally {
      setBusyCode("");
    }
  };

  const remove = (doc) => onChange((documents || []).filter((d) => d.storagePath !== doc.storagePath));

  const view = async (doc) => {
    try {
      await openPrivateDocument(doc.storagePath);
    } catch (err) {
      onError?.(err.message || "We couldn't open this document.");
    }
  };

  if (!requirements?.length) return <p className="pf-hint">No documents are needed for this step.</p>;

  return (
    <div>
      {requirements.map((r) => {
        const files = documentsOfType(documents, r.documentTypeCode);
        const canAdd = !disabled && files.length < (r.maxFiles || 1);
        const inputId = `doc-${process}-${r.documentTypeCode}`;
        const rules = [
          r.allowedMimeTypes?.length ? r.allowedMimeTypes.map(mimeLabel).join(", ") : null,
          r.maxSizeMB ? `up to ${r.maxSizeMB} MB` : null,
          (r.maxFiles || 1) > 1 ? `up to ${r.maxFiles} files` : null,
          r.maxAgeDays ? `issued within ${r.maxAgeDays} days` : null,
        ].filter(Boolean);
        return (
          <div key={r.documentTypeCode} className="pc-doc">
            <div className="pc-doc-head">
              <strong>
                {r.label}
                {r.required ? " *" : " (optional)"}
              </strong>
              <span className="pc-muted">{rules.join(" · ")}</span>
            </div>
            {r.description ? <p className="pf-hint">{r.description}</p> : null}
            {files.map((doc, i) => (
              <div key={doc.storagePath} className="pc-file">
                <span>{fileLabel(doc, i)}</span>
                {doc.reviewStatus === "ACCEPTED" ? <span className="pc-badge ok">Accepted</span> : null}
                {doc.reviewStatus === "REJECTED" ? <span className="pc-badge bad">Rejected{doc.rejectionReason ? `: ${doc.rejectionReason}` : ""}</span> : null}
                <button type="button" className="pf-link" onClick={() => view(doc)}>
                  View
                </button>
                {locked.has(doc.storagePath) ? <span className="pc-muted">from your registration</span> : null}
                {!disabled && !locked.has(doc.storagePath) ? (
                  <button type="button" className="pf-link" onClick={() => remove(doc)} aria-label={`Remove ${fileLabel(doc, i)}`}>
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
            {canAdd ? (
              <div className="pc-upload">
                {r.maxAgeDays ? (
                  <label className="pf-field" htmlFor={`${inputId}-date`}>
                    <span>Issue date</span>
                    <input
                      id={`${inputId}-date`}
                      type="date"
                      max={todayYmd()}
                      value={dates[r.documentTypeCode] || ""}
                      onChange={(e) => setDates((d) => ({ ...d, [r.documentTypeCode]: e.target.value }))}
                    />
                  </label>
                ) : null}
                <label className="pf-btn ghost" htmlFor={inputId}>
                  {busyCode === r.documentTypeCode ? "Uploading…" : files.length ? "+ Add another file" : "+ Upload file"}
                  <input
                    id={inputId}
                    type="file"
                    hidden
                    accept={(r.allowedMimeTypes || []).join(",")}
                    disabled={Boolean(busyCode)}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      upload(r, file);
                    }}
                  />
                </label>
              </div>
            ) : null}
          </div>
        );
      })}
      {requirements.some((r) => r.scope === "OWNER" && /aadhaar/i.test(`${r.documentTypeCode} ${r.label}`)) ? (
        <p className="pf-hint">For Aadhaar, upload a masked copy (first 8 digits hidden).</p>
      ) : null}
    </div>
  );
};

export default DocumentChecklist;
