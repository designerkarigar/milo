import React from "react";
import { CButton, CFormCheck, CFormInput, CFormSelect } from "@coreui/react";

/** Stored requirement list → editor rows (strings for inputs). */
export const toRequirementRows = (list) => (list || []).map((r) => ({ documentTypeCode: r.documentTypeCode, required: r.required === true, maxFiles: r.maxFiles ?? "" }));

/**
 * Ordered list of { documentTypeCode, required, maxFiles } rows. `types` = document types to choose from (ACTIVE only:
 * the backend refuses inactive codes). Empty maxFiles = the type's own limit.
 */
const RequirementsListEditor = ({ rows, onChange, types, idPrefix = "req" }) => {
  const update = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i, delta) => {
    const next = [...rows];
    const [row] = next.splice(i, 1);
    next.splice(i + delta, 0, row);
    onChange(next);
  };
  const activeTypes = (types || []).filter((t) => t.status !== "INACTIVE");
  const used = new Set(rows.map((r) => r.documentTypeCode));

  return (
    <div>
      {rows.length === 0 ? <p className="small text-medium-emphasis mb-2">No documents. Add one below.</p> : null}
      {rows.map((row, i) => (
        <div key={i} className="d-flex flex-wrap gap-2 align-items-center mb-2">
          <CFormSelect size="sm" style={{ maxWidth: 320 }} aria-label={`Document ${i + 1}`} value={row.documentTypeCode} onChange={(e) => update(i, { documentTypeCode: e.target.value })}>
            <option value="">Choose a document type…</option>
            {activeTypes
              .filter((t) => t.code === row.documentTypeCode || !used.has(t.code))
              .map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label} ({t.code})
                </option>
              ))}
            {row.documentTypeCode && !activeTypes.some((t) => t.code === row.documentTypeCode) ? <option value={row.documentTypeCode}>{row.documentTypeCode} (inactive or unknown)</option> : null}
          </CFormSelect>
          <CFormCheck id={`${idPrefix}-required-${i}`} label="Required" checked={row.required} onChange={(e) => update(i, { required: e.target.checked })} />
          <CFormInput
            size="sm"
            type="number"
            min="1"
            max="20"
            style={{ maxWidth: 110 }}
            placeholder="Max files"
            aria-label={`Max files for document ${i + 1}`}
            value={row.maxFiles}
            onChange={(e) => update(i, { maxFiles: e.target.value })}
          />
          <CButton size="sm" color="secondary" variant="ghost" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}>
            ↑
          </CButton>
          <CButton size="sm" color="secondary" variant="ghost" disabled={i === rows.length - 1} aria-label="Move down" onClick={() => move(i, 1)}>
            ↓
          </CButton>
          <CButton size="sm" color="danger" variant="ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            Remove
          </CButton>
        </div>
      ))}
      <CButton size="sm" color="secondary" variant="outline" onClick={() => onChange([...rows, { documentTypeCode: "", required: true, maxFiles: "" }])}>
        Add document
      </CButton>
    </div>
  );
};

export default RequirementsListEditor;
