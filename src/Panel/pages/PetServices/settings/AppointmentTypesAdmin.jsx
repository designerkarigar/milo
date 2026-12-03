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
import RequirementsListEditor, { toRequirementRows } from "./RequirementsListEditor";
import { saveAppointmentType } from "../../../../utils/Functions/PetServices/petServicesApi";
import { COMPLETION_ACTIONS, DEPARTMENTS, DOCUMENTS_MODES, buildAppointmentType, formatMoney } from "../../../../utils/Functions/PetServices/petServicesRules";

const EMPTY = {
  code: "",
  label: "",
  description: "",
  allowedDepartments: ["MUNICIPAL"],
  documentsMode: "BRING_TO_APPOINTMENT",
  slotPolicy: { slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30, minLeadHours: 2, cancelCutoffHours: 12 },
  autoConfirm: false,
  feeEnabled: false,
  feeAmount: "",
  feeCurrency: "INR",
  feeNote: "",
  completionAction: "NONE",
  followUpAfterDays: "",
  overrideRequirements: false,
  requiredDocuments: [],
  status: "ACTIVE",
  sortOrder: 0,
};

const toForm = (t) => ({
  ...EMPTY,
  ...t,
  description: t.description || "",
  slotPolicy: { ...EMPTY.slotPolicy, ...(t.slotPolicy || {}) },
  feeEnabled: Boolean(t.fee),
  feeAmount: t.fee?.amount ?? "",
  feeCurrency: t.fee?.currency || "INR",
  feeNote: t.fee?.note || "",
  followUpAfterDays: t.followUpAfterDays ?? "",
  overrideRequirements: Array.isArray(t.requiredDocuments),
  requiredDocuments: toRequirementRows(t.requiredDocuments),
  sortOrder: t.sortOrder ?? 0,
});

const POLICY_FIELDS = [
  ["slotDurationMins", "Slot length (min)"],
  ["defaultCapacity", "Capacity per slot"],
  ["bookingWindowDays", "Bookable days ahead"],
  ["minLeadHours", "Minimum notice (h)"],
  ["cancelCutoffHours", "Owner can cancel until (h before)"],
];

/** Kinds of appointment (e.g. municipal registration): slots, fee, documents, what happens on completion. */
const AppointmentTypesAdmin = ({ appointmentTypes, documentTypes, onChanged }) => {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key, value) => setForm({ ...form, [key]: value });
  const setPolicy = (key, value) => setForm({ ...form, slotPolicy: { ...form.slotPolicy, [key]: value } });
  const toggleDepartment = (d) => set("allowedDepartments", form.allowedDepartments.includes(d) ? form.allowedDepartments.filter((x) => x !== d) : [...form.allowedDepartments, d]);

  const save = async () => {
    const built = buildAppointmentType(form);
    if (built.error) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveAppointmentType(built.body);
      toast.success(form.isNew ? "Appointment type created." : "Appointment type saved.");
      setForm(null);
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="d-flex justify-content-end mb-2">
        <CButton
          size="sm"
          color="primary"
          onClick={() => {
            setError("");
            setForm({ ...EMPTY, isNew: true });
          }}
        >
          New appointment type
        </CButton>
      </div>
      <CTable small responsive hover className="align-middle bg-white">
        <CTableHead>
          <CTableRow>
            <CTableHeaderCell>Type</CTableHeaderCell>
            <CTableHeaderCell>Departments</CTableHeaderCell>
            <CTableHeaderCell>Slots</CTableHeaderCell>
            <CTableHeaderCell>Fee</CTableHeaderCell>
            <CTableHeaderCell>Status</CTableHeaderCell>
            <CTableHeaderCell />
          </CTableRow>
        </CTableHead>
        <CTableBody>
          {appointmentTypes.map((t) => (
            <CTableRow key={t.code}>
              <CTableDataCell>
                {t.label}
                <div className="small text-medium-emphasis">
                  {t.code}
                  {t.autoConfirm ? " · confirms automatically" : ""}
                </div>
              </CTableDataCell>
              <CTableDataCell className="small">{(t.allowedDepartments || []).join(", ")}</CTableDataCell>
              <CTableDataCell className="small">
                {t.slotPolicy?.slotDurationMins} min · {t.slotPolicy?.defaultCapacity} per slot · {t.slotPolicy?.bookingWindowDays} days ahead
              </CTableDataCell>
              <CTableDataCell className="small">{t.fee ? formatMoney(t.fee) : "Free"}</CTableDataCell>
              <CTableDataCell>
                <StatusBadge status={t.status} />
              </CTableDataCell>
              <CTableDataCell className="text-end">
                <CButton
                  size="sm"
                  color="primary"
                  variant="outline"
                  onClick={() => {
                    setError("");
                    setForm(toForm(t));
                  }}
                >
                  Edit
                </CButton>
              </CTableDataCell>
            </CTableRow>
          ))}
        </CTableBody>
      </CTable>

      <CModal visible={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} size="xl">
        <CModalHeader>
          <CModalTitle>{form?.isNew ? "New appointment type" : `Edit ${form?.code}`}</CModalTitle>
        </CModalHeader>
        {form ? (
          <CModalBody>
            <CRow className="g-2">
              <CCol md={4}>
                <CFormInput id="apptype-code" label="Code" disabled={!form.isNew} placeholder="MUNICIPAL_REGISTRATION" value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} />
              </CCol>
              <CCol md={5}>
                <CFormInput id="apptype-label" label="Label" maxLength={120} value={form.label} onChange={(e) => set("label", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormSelect id="apptype-status" label="Status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </CFormSelect>
              </CCol>
              <CCol xs={12}>
                <CFormTextarea id="apptype-description" label="Description (optional)" rows={2} maxLength={1000} value={form.description} onChange={(e) => set("description", e.target.value)} />
              </CCol>
              <CCol xs={12}>
                <div className="small mb-1">Offered by centers of</div>
                <div className="d-flex flex-wrap gap-3">
                  {DEPARTMENTS.map((d) => (
                    <CFormCheck key={d} id={`dept-${d}`} label={d.toLowerCase()} checked={form.allowedDepartments.includes(d)} onChange={() => toggleDepartment(d)} />
                  ))}
                </div>
              </CCol>
              {POLICY_FIELDS.map(([key, label]) => (
                <CCol key={key} md={2}>
                  <CFormInput id={`apptype-policy-${key}`} type="number" min="0" label={label} value={form.slotPolicy[key]} onChange={(e) => setPolicy(key, e.target.value)} />
                </CCol>
              ))}
              <CCol md={2} className="d-flex align-items-end">
                <CFormCheck id="type-auto-confirm" label="Confirm automatically" checked={form.autoConfirm} onChange={(e) => set("autoConfirm", e.target.checked)} />
              </CCol>
              <CCol md={3}>
                <CFormCheck id="type-fee" label="Charges a fee (paid at the center)" checked={form.feeEnabled} onChange={(e) => set("feeEnabled", e.target.checked)} />
              </CCol>
              {form.feeEnabled ? (
                <>
                  <CCol md={2}>
                    <CFormInput id="apptype-fee" type="number" min="0" step="any" label="Fee" value={form.feeAmount} onChange={(e) => set("feeAmount", e.target.value)} />
                  </CCol>
                  <CCol md={2}>
                    <CFormInput id="apptype-currency" label="Currency" maxLength={3} value={form.feeCurrency} onChange={(e) => set("feeCurrency", e.target.value.toUpperCase())} />
                  </CCol>
                  <CCol md={5}>
                    <CFormInput id="apptype-fee-note" label="Fee note (optional)" maxLength={200} value={form.feeNote} onChange={(e) => set("feeNote", e.target.value)} />
                  </CCol>
                </>
              ) : null}
              <CCol md={4}>
                <CFormSelect id="apptype-documents" label="Documents" value={form.documentsMode} onChange={(e) => set("documentsMode", e.target.value)}>
                  {DOCUMENTS_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m === "UPLOAD_BEFORE_BOOKING" ? "Must be uploaded before booking" : "Listed for the owner to bring"}
                    </option>
                  ))}
                </CFormSelect>
              </CCol>
              <CCol md={4}>
                <CFormSelect id="apptype-when-completed" label="When completed" value={form.completionAction} onChange={(e) => set("completionAction", e.target.value)}>
                  {COMPLETION_ACTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a === "EXPECT_REGISTRATION_CERTIFICATE" ? "Remind the owner to upload the certificate" : "Nothing"}
                    </option>
                  ))}
                </CFormSelect>
              </CCol>
              <CCol md={2}>
                <CFormInput id="apptype-reminder-after" type="number" min="1" max="90" label="Reminder after (days)" placeholder="default 3" value={form.followUpAfterDays} onChange={(e) => set("followUpAfterDays", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="apptype-sort-order" type="number" label="Sort order" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </CCol>
              <CCol xs={12}>
                <CFormCheck
                  id="type-override-docs"
                  label="Use its own document list (instead of the Appointment booking default)"
                  checked={form.overrideRequirements}
                  onChange={(e) => set("overrideRequirements", e.target.checked)}
                />
                {form.overrideRequirements ? (
                  <div className="mt-2">
                    <RequirementsListEditor rows={form.requiredDocuments} onChange={(rows) => set("requiredDocuments", rows)} types={documentTypes} idPrefix="type-req" />
                  </div>
                ) : null}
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

export default AppointmentTypesAdmin;
