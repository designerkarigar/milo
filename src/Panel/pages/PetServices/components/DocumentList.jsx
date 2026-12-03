import React, { useState } from "react";
import { CButton, CButtonGroup, CFormInput, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { toast } from "react-toastify";
import StatusBadge from "./StatusBadge";
import { getDocumentUrl } from "../../../../utils/Functions/PetServices/petServicesApi";
import { formatDateTime } from "../../../../utils/Functions/PetServices/petServicesRules";

const fileName = (path) => String(path || "").split("/").pop();
const sizeText = (bytes) => {
  const n = Number(bytes);
  if (!(n > 0)) return "";
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
};

/**
 * Opens a private document: a fresh 5-minute signed link per click, opened in a new tab, never stored.
 * The tab is opened before the request so the browser does not treat it as an unrequested popup.
 */
export const openDocument = async ({ storagePath, entityType, uid }) => {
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
    toast.error(err.message || "We couldn't open the document.");
  }
};

/**
 * Documents attached to a record. `canOpen` = the backend's canOpenDocuments (agents must claim the record first).
 * With `reviewable`, each row gets Accept / Reject (+ reason); `choices` = { [storagePath]: { reviewStatus, rejectionReason } }.
 */
const DocumentList = ({ documents, entityType, uid, canOpen, labels = {}, reviewable = false, choices = {}, onChoicesChange }) => {
  const [opening, setOpening] = useState("");
  const list = documents || [];
  if (list.length === 0) return <p className="text-medium-emphasis small mb-0">No documents attached.</p>;

  const open = async (doc) => {
    setOpening(doc.storagePath);
    await openDocument({ storagePath: doc.storagePath, entityType, uid });
    setOpening("");
  };
  const choose = (path, patch) => onChoicesChange({ ...choices, [path]: { ...(choices[path] || {}), ...patch } });

  return (
    <>
      {!canOpen ? <p className="small text-medium-emphasis">Claim this item to open its documents.</p> : null}
      <CTable small responsive className="align-middle">
        <CTableHead>
          <CTableRow>
            <CTableHeaderCell>Document</CTableHeaderCell>
            <CTableHeaderCell>File</CTableHeaderCell>
            <CTableHeaderCell>Review</CTableHeaderCell>
            {reviewable ? <CTableHeaderCell>Your decision</CTableHeaderCell> : null}
            <CTableHeaderCell />
          </CTableRow>
        </CTableHead>
        <CTableBody>
          {list.map((doc) => {
            const choice = choices[doc.storagePath] || {};
            return (
              <CTableRow key={doc.storagePath}>
                <CTableDataCell>
                  <div>{labels[doc.documentTypeCode] || doc.documentTypeCode}</div>
                  {doc.issuedAt ? <div className="small text-medium-emphasis">Issued {formatDateTime(doc.issuedAt)}</div> : null}
                </CTableDataCell>
                <CTableDataCell className="small text-break">
                  {fileName(doc.storagePath)}
                  <div className="text-medium-emphasis">{[doc.contentType, sizeText(doc.sizeBytes)].filter(Boolean).join(" · ")}</div>
                </CTableDataCell>
                <CTableDataCell>
                  <StatusBadge status={doc.reviewStatus || "PENDING"} />
                  {doc.rejectionReason ? <div className="small text-danger">{doc.rejectionReason}</div> : null}
                </CTableDataCell>
                {reviewable ? (
                  <CTableDataCell style={{ minWidth: 220 }}>
                    <CButtonGroup size="sm" role="group" aria-label={`Decision for ${doc.documentTypeCode}`}>
                      <CButton color="success" variant={choice.reviewStatus === "ACCEPTED" ? undefined : "outline"} onClick={() => choose(doc.storagePath, { reviewStatus: choice.reviewStatus === "ACCEPTED" ? "" : "ACCEPTED" })}>
                        Accept
                      </CButton>
                      <CButton color="danger" variant={choice.reviewStatus === "REJECTED" ? undefined : "outline"} onClick={() => choose(doc.storagePath, { reviewStatus: choice.reviewStatus === "REJECTED" ? "" : "REJECTED" })}>
                        Reject
                      </CButton>
                    </CButtonGroup>
                    {choice.reviewStatus === "REJECTED" ? (
                      <CFormInput
                        size="sm"
                        className="mt-1"
                        placeholder="Why? (shown to the owner)"
                        aria-label={`Rejection reason for ${doc.documentTypeCode}`}
                        maxLength={300}
                        value={choice.rejectionReason || ""}
                        onChange={(e) => choose(doc.storagePath, { rejectionReason: e.target.value })}
                      />
                    ) : null}
                  </CTableDataCell>
                ) : null}
                <CTableDataCell className="text-end">
                  <CButton size="sm" color="primary" variant="outline" disabled={!canOpen || opening === doc.storagePath} onClick={() => open(doc)}>
                    {opening === doc.storagePath ? "Opening…" : "Open"}
                  </CButton>
                </CTableDataCell>
              </CTableRow>
            );
          })}
        </CTableBody>
      </CTable>
    </>
  );
};

export default DocumentList;
