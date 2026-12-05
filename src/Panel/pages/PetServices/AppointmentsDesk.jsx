import React, { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CAlert, CButton, CContainer, CFormCheck, CFormInput, CFormSelect, CTable, CTableBody, CTableDataCell, CTableHead, CTableHeaderCell, CTableRow } from "@coreui/react";
import { FadeLoader } from "react-spinners";
import { toast } from "react-toastify";
import StatusBadge from "./components/StatusBadge";
import StatusTimeline from "./components/StatusTimeline";
import DocumentList from "./components/DocumentList";
import ConfirmWithReason from "./components/ConfirmWithReason";
import RescheduleModal from "./components/RescheduleModal";
import useDocumentTypeLabels from "./components/useDocumentTypeLabels";
import {
  ENTITY_TYPES,
  listAppointments,
  listPetRegistrations,
  rescheduleAppointment,
  searchAppointmentCenters,
  updateAppointmentStatus,
} from "../../../utils/Functions/PetServices/petServicesApi";
import {
  APPOINTMENT_MOVE_LABELS,
  APPOINTMENT_STATUSES,
  addDaysLocal,
  appointmentActions,
  formatDay,
  groupAppointmentsByDay,
  localDayBoundary,
  statusStyle,
  toLocalDate,
} from "../../../utils/Functions/PetServices/petServicesRules";

const PAGE_SIZE = 100;
const MOVE_COLORS = { CONFIRMED: "success", COMPLETED: "success", REJECTED: "danger", CANCELED: "secondary", NO_SHOW: "dark", RESCHEDULE: "primary" };
const CENTER_KEY = "petServices.desk.centerId";

/** /dashboard/pet-services/appointments — appointments at one center, day by day. */
const AppointmentsDesk = () => {
  const navigate = useNavigate();
  const labels = useDocumentTypeLabels();
  const [centers, setCenters] = useState(null);
  const [centerId, setCenterId] = useState(() => localStorage.getItem(CENTER_KEY) || "");
  const [from, setFrom] = useState(toLocalDate());
  const [to, setTo] = useState(addDaysLocal(toLocalDate(), 6));
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const [truncated, setTruncated] = useState(false);
  const [expanded, setExpanded] = useState("");
  const [move, setMove] = useState(null); // { appointment, status }
  const [internal, setInternal] = useState(false);
  const [rescheduling, setRescheduling] = useState(null);
  const latestRequest = useRef(0);

  useEffect(() => {
    searchAppointmentCenters()
      .then((list) => {
        setCenters(list);
        if (list.length && !list.some((c) => c.uid === localStorage.getItem(CENTER_KEY))) setCenterId(list[0].uid);
      })
      .catch((err) => {
        toast.error(err.message);
        setCenters([]);
      });
  }, []);

  // `silent`: refresh after an action — keep the current rows on screen instead of showing the loader.
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!centerId) return;
    const fromMs = localDayBoundary(from);
    const toMs = localDayBoundary(to, true);
    if (fromMs === null || toMs === null || toMs < fromMs) {
      toast.error("Pick a valid date range.");
      return;
    }
    const request = ++latestRequest.current; // ignore replies to an older center / date range
    if (!silent) setRows(null);
    try {
      const list = await listAppointments({ centerId, from: fromMs, to: toMs, status, pageSize: PAGE_SIZE });
      if (request !== latestRequest.current) return;
      setRows(list);
      setTruncated(list.length === PAGE_SIZE);
    } catch (err) {
      if (request !== latestRequest.current) return;
      toast.error(err.message);
      setRows([]);
    }
  }, [centerId, from, to, status]);

  useEffect(() => {
    load();
  }, [load]);

  const chooseCenter = (uid) => {
    setCenterId(uid);
    localStorage.setItem(CENTER_KEY, uid);
  };

  const start = (appointment, action) => {
    if (action === "RESCHEDULE") setRescheduling(appointment);
    else {
      setInternal(false);
      setMove({ appointment, status: action });
    }
  };

  const confirmMove = async ({ reason }) => {
    await updateAppointmentStatus(move.appointment.uid, move.status, { note: reason || undefined, internal });
    toast.success(`Appointment ${statusStyle(move.status).label.toLowerCase()}.`);
    setMove(null);
    await load({ silent: true });
  };

  const openRegistration = async (appointment) => {
    try {
      const registrations = await listPetRegistrations({ petId: appointment.petId, pageSize: 50 });
      const match = registrations.find((r) => r.appointmentId === appointment.uid);
      if (match) navigate(`/dashboard/pet-services/registration?uid=${encodeURIComponent(match.uid)}`);
      else toast.info("No certificate has been uploaded for this appointment yet.");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const center = (centers || []).find((c) => c.uid === centerId);
  const groups = groupAppointmentsByDay(rows || []);

  return (
    <CContainer fluid className="py-3">
      <h4 className="mb-3">Appointments desk</h4>
      <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
        <CFormSelect id="desk-center" label="Center" style={{ minWidth: 260 }} value={centerId} disabled={!centers} onChange={(e) => chooseCenter(e.target.value)}>
          {!centers ? <option>Loading…</option> : null}
          {centers?.length === 0 ? <option value="">No active centers</option> : null}
          {(centers || []).map((c) => (
            <option key={c.uid} value={c.uid}>
              {c.name}
              {c.location?.city ? ` · ${c.location.city}` : ""}
            </option>
          ))}
        </CFormSelect>
        <CFormInput id="desk-from" type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} style={{ maxWidth: 170 }} />
        <CFormInput id="desk-to" type="date" label="To" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ maxWidth: 170 }} />
        <CFormSelect id="desk-status" label="Status" value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 180 }}>
          <option value="">Any</option>
          {APPOINTMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusStyle(s).label}
            </option>
          ))}
        </CFormSelect>
        <CButton
          color="secondary"
          variant="outline"
          onClick={() => {
            setFrom(toLocalDate());
            setTo(toLocalDate());
          }}
        >
          Today
        </CButton>
        <CButton color="secondary" variant="outline" onClick={load} disabled={!centerId}>
          Refresh
        </CButton>
      </div>
      {center?.timezone ? <p className="small text-medium-emphasis">Times shown in your browser's time zone; the center works in {center.timezone}.</p> : null}
      {truncated ? <CAlert color="info">Showing the first {PAGE_SIZE} appointments. Narrow the dates to see the rest.</CAlert> : null}

      {!centerId ? null : rows === null ? (
        <div className="d-flex justify-content-center py-5">
          <FadeLoader color="#00a3da" />
        </div>
      ) : groups.length === 0 ? (
        <p className="text-medium-emphasis">No appointments in these days.</p>
      ) : (
        groups.map((group) => (
          <div key={group.day} className="mb-4">
            <h6>{formatDay(localDayBoundary(group.day))}</h6>
            <CTable small responsive hover className="align-middle bg-white">
              <CTableHead>
                <CTableRow>
                  <CTableHeaderCell style={{ width: 80 }}>Time</CTableHeaderCell>
                  <CTableHeaderCell>Pet</CTableHeaderCell>
                  <CTableHeaderCell>Owner</CTableHeaderCell>
                  <CTableHeaderCell>Type</CTableHeaderCell>
                  <CTableHeaderCell>Status</CTableHeaderCell>
                  <CTableHeaderCell />
                </CTableRow>
              </CTableHead>
              <CTableBody>
                {group.items.map((a) => (
                  <Fragment key={a.uid}>
                    <CTableRow>
                      <CTableDataCell>{new Date(Number(a.appointmentAt)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</CTableDataCell>
                      <CTableDataCell>{a.petName || a.petId}</CTableDataCell>
                      <CTableDataCell className="small">{a.userName}</CTableDataCell>
                      <CTableDataCell className="small">{a.appointmentTypeLabel || a.appointmentType}</CTableDataCell>
                      <CTableDataCell>
                        <StatusBadge status={a.bookingStatus} />
                      </CTableDataCell>
                      <CTableDataCell className="text-end text-nowrap">
                        {appointmentActions(a).map((action) => (
                          <CButton
                            key={action}
                            size="sm"
                            color={MOVE_COLORS[action]}
                            variant={action === "CONFIRMED" || action === "COMPLETED" ? undefined : "outline"}
                            className="me-1"
                            onClick={() => start(a, action)}
                          >
                            {APPOINTMENT_MOVE_LABELS[action]}
                          </CButton>
                        ))}
                        <CButton size="sm" color="link" aria-expanded={expanded === a.uid} onClick={() => setExpanded(expanded === a.uid ? "" : a.uid)}>
                          {expanded === a.uid ? "Hide" : "Details"}
                        </CButton>
                      </CTableDataCell>
                    </CTableRow>
                    {expanded === a.uid ? (
                      <CTableRow>
                        <CTableDataCell colSpan={6} className="bg-light">
                          <div className="row g-3">
                            <div className="col-lg-7">
                              {a.notes ? <p className="small mb-2">Owner's note: {a.notes}</p> : null}
                              {a.fee ? <p className="small mb-2">Fee: {`${a.fee.amount} ${a.fee.currency}`} (paid at the center)</p> : null}
                              <DocumentList documents={a.documents} entityType={ENTITY_TYPES.APPOINTMENT} uid={a.uid} canOpen labels={labels} />
                              {a.completionAction === "EXPECT_REGISTRATION_CERTIFICATE" ? (
                                <CButton size="sm" color="secondary" variant="outline" className="mt-2" onClick={() => openRegistration(a)}>
                                  Open the registration certificate
                                </CButton>
                              ) : null}
                            </div>
                            <div className="col-lg-5">
                              <StatusTimeline history={a.statusHistory} />
                            </div>
                          </div>
                        </CTableDataCell>
                      </CTableRow>
                    ) : null}
                  </Fragment>
                ))}
              </CTableBody>
            </CTable>
          </div>
        ))
      )}

      <ConfirmWithReason
        visible={Boolean(move)}
        title={move ? `${APPOINTMENT_MOVE_LABELS[move.status]} · ${move.appointment.petName || move.appointment.petId}` : ""}
        description={move?.status === "CANCELED" || move?.status === "REJECTED" ? "The slot is released and the owner is notified." : "The owner is notified."}
        confirmLabel={move ? APPOINTMENT_MOVE_LABELS[move.status] : ""}
        confirmColor={move ? MOVE_COLORS[move.status] : "primary"}
        allowNote={false}
        reasonLabel={internal ? "Note (staff only, optional)" : "Note to the owner (optional)"}
        onConfirm={confirmMove}
        onClose={() => setMove(null)}
      >
        <CFormCheck className="mb-2" id="appointment-note-internal" label="Keep the note internal (staff only)" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
      </ConfirmWithReason>

      <RescheduleModal
        appointment={rescheduling}
        onPick={async (date, slotStart) => {
          await rescheduleAppointment(rescheduling.uid, date, slotStart);
          toast.success("Appointment rescheduled. The owner is notified.");
          setRescheduling(null);
          await load({ silent: true });
        }}
        onClose={() => setRescheduling(null)}
      />
    </CContainer>
  );
};

export default AppointmentsDesk;
