import React, { useState } from "react";
import {
  CButton,
  CCol,
  CFormCheck,
  CFormInput,
  CFormSelect,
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
import { saveAppointmentCenter } from "../../../../utils/Functions/PetServices/petServicesApi";
import { DEPARTMENTS, WEEKDAYS, buildCenter } from "../../../../utils/Functions/PetServices/petServicesRules";

const DEFAULT_HOURS = [{ start: "10:00", end: "13:00" }];
const EMPTY = {
  name: "",
  organization: "",
  department: "MUNICIPAL",
  appointmentTypes: [],
  typeOverrides: {},
  address: "",
  city: "",
  state: "",
  zip: "",
  country: "India",
  lat: "",
  long: "",
  timezone: "Asia/Kolkata",
  weeklySchedule: { MON: DEFAULT_HOURS, TUE: DEFAULT_HOURS, WED: DEFAULT_HOURS, THU: DEFAULT_HOURS, FRI: DEFAULT_HOURS },
  holidays: "",
  phone: "",
  email: "",
  status: "ACTIVE",
};

const toForm = (c) => ({
  ...EMPTY,
  uid: c.uid,
  name: c.name || "",
  organization: c.organization || "",
  department: c.department,
  appointmentTypes: c.appointmentTypes || [],
  typeOverrides: Object.fromEntries(
    Object.entries(c.typeOverrides || {}).map(([code, o]) => [
      code,
      { capacity: o.capacity ?? "", slotDurationMins: o.slotDurationMins ?? "", overrideRequirements: Array.isArray(o.requiredDocuments), requiredDocuments: toRequirementRows(o.requiredDocuments) },
    ])
  ),
  address: c.location?.address || "",
  city: c.location?.city || "",
  state: c.location?.state || "",
  zip: c.location?.zip || "",
  country: c.location?.country || "",
  lat: c.location?.lat ?? "",
  long: c.location?.long ?? "",
  timezone: c.timezone || "Asia/Kolkata",
  weeklySchedule: c.weeklySchedule || {},
  holidays: (c.holidays || []).join(", "),
  phone: c.contact?.phone || "",
  email: c.contact?.email || "",
  status: c.status || "ACTIVE",
});

const hoursText = (schedule) =>
  WEEKDAYS.filter((d) => schedule?.[d]?.length)
    .map((d) => `${d} ${schedule[d].map((w) => `${w.start}-${w.end}`).join(", ")}`)
    .join(" · ");

/** Weekly opening hours: up to 6 windows per day. */
const ScheduleEditor = ({ schedule, onChange }) => {
  const setDay = (day, windows) => onChange({ ...schedule, [day]: windows });
  return (
    <div>
      {WEEKDAYS.map((day) => {
        const windows = schedule?.[day] || [];
        return (
          <div key={day} className="d-flex flex-wrap align-items-center gap-2 mb-1">
            <span className="small fw-semibold" style={{ width: 40 }}>
              {day}
            </span>
            {windows.length === 0 ? <span className="small text-medium-emphasis">Closed</span> : null}
            {windows.map((w, i) => (
              <span key={i} className="d-flex align-items-center gap-1">
                <CFormInput size="sm" type="time" aria-label={`${day} window ${i + 1} opens`} value={w.start} onChange={(e) => setDay(day, windows.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                –
                <CFormInput size="sm" type="time" aria-label={`${day} window ${i + 1} closes`} value={w.end} onChange={(e) => setDay(day, windows.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <CButton size="sm" color="danger" variant="ghost" aria-label={`Remove ${day} window ${i + 1}`} onClick={() => setDay(day, windows.filter((_, j) => j !== i))}>
                  ×
                </CButton>
              </span>
            ))}
            {windows.length < 6 ? (
              <CButton size="sm" color="secondary" variant="ghost" onClick={() => setDay(day, [...windows, { start: "14:00", end: "17:00" }])}>
                + hours
              </CButton>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** Appointment centers of every department. Closing a center or dropping a type with open appointments is refused. */
const CentersAdmin = ({ centers, appointmentTypes, documentTypes, onChanged }) => {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key, value) => setForm({ ...form, [key]: value });
  const offerable = appointmentTypes.filter((t) => t.status === "ACTIVE" && (t.allowedDepartments || []).includes(form?.department));
  const toggleType = (code) => set("appointmentTypes", form.appointmentTypes.includes(code) ? form.appointmentTypes.filter((c) => c !== code) : [...form.appointmentTypes, code]);
  const setOverride = (code, patch) => set("typeOverrides", { ...form.typeOverrides, [code]: { ...(form.typeOverrides[code] || {}), ...patch } });
  const typeLabel = (code) => appointmentTypes.find((t) => t.code === code)?.label || code;

  const save = async () => {
    const built = buildCenter(form);
    if (built.error) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveAppointmentCenter(built.body);
      toast.success(form.uid ? "Center saved." : "Center created.");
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
            setForm({ ...EMPTY });
          }}
        >
          New center
        </CButton>
      </div>
      <CTable small responsive hover className="align-middle bg-white">
        <CTableHead>
          <CTableRow>
            <CTableHeaderCell>Center</CTableHeaderCell>
            <CTableHeaderCell>Department</CTableHeaderCell>
            <CTableHeaderCell>Offers</CTableHeaderCell>
            <CTableHeaderCell>Hours</CTableHeaderCell>
            <CTableHeaderCell>Status</CTableHeaderCell>
            <CTableHeaderCell />
          </CTableRow>
        </CTableHead>
        <CTableBody>
          {centers.map((c) => (
            <CTableRow key={c.uid}>
              <CTableDataCell>
                {c.name}
                <div className="small text-medium-emphasis">{[c.location?.city, c.organization].filter(Boolean).join(" · ")}</div>
              </CTableDataCell>
              <CTableDataCell className="small">{c.department}</CTableDataCell>
              <CTableDataCell className="small">{(c.appointmentTypes || []).map(typeLabel).join(", ")}</CTableDataCell>
              <CTableDataCell className="small">{hoursText(c.weeklySchedule)}</CTableDataCell>
              <CTableDataCell>
                <StatusBadge status={c.status} />
              </CTableDataCell>
              <CTableDataCell className="text-end">
                <CButton
                  size="sm"
                  color="primary"
                  variant="outline"
                  onClick={() => {
                    setError("");
                    setForm(toForm(c));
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
          <CModalTitle>{form?.uid ? `Edit ${form.name}` : "New center"}</CModalTitle>
        </CModalHeader>
        {form ? (
          <CModalBody>
            <CRow className="g-2">
              <CCol md={5}>
                <CFormInput id="center-name" label="Name" maxLength={150} value={form.name} onChange={(e) => set("name", e.target.value)} />
              </CCol>
              <CCol md={4}>
                <CFormInput id="center-organization" label="Organization (optional)" maxLength={150} value={form.organization} onChange={(e) => set("organization", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormSelect id="center-status" label="Status" value={form.status} onChange={(e) => set("status", e.target.value)}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Closed</option>
                </CFormSelect>
              </CCol>
              <CCol md={3}>
                <CFormSelect id="center-department" label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value, appointmentTypes: [] })}>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d.toLowerCase()}
                    </option>
                  ))}
                </CFormSelect>
              </CCol>
              <CCol md={9}>
                <div className="small mb-1">Offers</div>
                {offerable.length === 0 ? <div className="small text-medium-emphasis">No active appointment types for this department.</div> : null}
                <div className="d-flex flex-wrap gap-3">
                  {offerable.map((t) => (
                    <CFormCheck key={t.code} id={`center-type-${t.code}`} label={t.label} checked={form.appointmentTypes.includes(t.code)} onChange={() => toggleType(t.code)} />
                  ))}
                </div>
              </CCol>
              {form.appointmentTypes.map((code) => {
                const o = form.typeOverrides[code] || {};
                return (
                  <CCol xs={12} key={code} className="border rounded p-2">
                    <div className="small fw-semibold mb-1">{typeLabel(code)} at this center (leave empty to use the type's settings)</div>
                    <div className="d-flex flex-wrap gap-2 align-items-center">
                      <CFormInput size="sm" type="number" min="1" max="500" style={{ maxWidth: 160 }} placeholder="Capacity per slot" aria-label={`${code} capacity`} value={o.capacity ?? ""} onChange={(e) => setOverride(code, { capacity: e.target.value })} />
                      <CFormInput size="sm" type="number" min="5" max="480" style={{ maxWidth: 160 }} placeholder="Slot length (min)" aria-label={`${code} slot length`} value={o.slotDurationMins ?? ""} onChange={(e) => setOverride(code, { slotDurationMins: e.target.value })} />
                      <CFormCheck id={`center-docs-${code}`} label="Own document list" checked={Boolean(o.overrideRequirements)} onChange={(e) => setOverride(code, { overrideRequirements: e.target.checked, requiredDocuments: o.requiredDocuments || [] })} />
                    </div>
                    {o.overrideRequirements ? (
                      <div className="mt-2">
                        <RequirementsListEditor rows={o.requiredDocuments || []} onChange={(rows) => setOverride(code, { requiredDocuments: rows })} types={documentTypes} idPrefix={`center-${code}`} />
                      </div>
                    ) : null}
                  </CCol>
                );
              })}
              <CCol md={6}>
                <CFormInput id="center-address" label="Address" maxLength={300} value={form.address} onChange={(e) => set("address", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="center-city" label="City" maxLength={100} value={form.city} onChange={(e) => set("city", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="center-state" label="State" maxLength={100} value={form.state} onChange={(e) => set("state", e.target.value)} />
              </CCol>
              <CCol md={2}>
                <CFormInput id="center-pin-code" label="PIN code" maxLength={100} value={form.zip} onChange={(e) => set("zip", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormInput id="center-country" label="Country" maxLength={100} value={form.country} onChange={(e) => set("country", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormInput id="center-latitude" type="number" step="any" label="Latitude" value={form.lat} onChange={(e) => set("lat", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormInput id="center-longitude" type="number" step="any" label="Longitude" value={form.long} onChange={(e) => set("long", e.target.value)} />
              </CCol>
              <CCol md={3}>
                <CFormInput id="center-time-zone" label="Time zone" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} />
              </CCol>
              <CCol md={8}>
                <div className="small mb-1">Opening hours</div>
                <ScheduleEditor schedule={form.weeklySchedule} onChange={(s) => set("weeklySchedule", s)} />
              </CCol>
              <CCol md={4}>
                <CFormInput id="center-holidays" label="Holidays (YYYY-MM-DD, comma separated)" value={form.holidays} onChange={(e) => set("holidays", e.target.value)} />
                <CFormInput id="center-phone" className="mt-2" label="Phone (optional)" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
                <CFormInput id="center-email" className="mt-2" type="email" label="Email (optional)" value={form.email} onChange={(e) => set("email", e.target.value)} />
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

export default CentersAdmin;
