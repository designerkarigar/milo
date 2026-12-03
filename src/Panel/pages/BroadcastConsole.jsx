import React, { useState } from "react";
import { CAlert, CButton, CCard, CCardBody, CCol, CContainer, CForm, CFormInput, CFormLabel, CFormSelect, CFormTextarea, CRow } from "@coreui/react";
import { toast } from "react-toastify";
import { AUDIENCES, BROADCAST_TEMPLATES, MAX_BODY, MAX_TITLE, runBookingRemindersNow, sendBroadcast, validateBroadcast } from "../../utils/Functions/Admin/broadcastApi";

/** Manual run of the scheduled booking-reminder scan. */
const BookingRemindersCard = () => {
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState(null);
  const run = async () => {
    setRunning(true);
    try {
      const result = await runBookingRemindersNow();
      setLast({ ...result, at: Date.now() });
      toast.success(result.notified ? `Sent ${result.notified} reminder${result.notified === 1 ? "" : "s"}.` : "No reminders were due.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRunning(false);
    }
  };
  return (
    <CCard className="mb-3">
      <CCardBody>
        <div className="small text-medium-emphasis mb-2">Booking reminders</div>
        <p className="small mb-2">Sends reminders for upcoming bookings now instead of waiting for the scheduled run. Bookings that were already reminded aren't reminded again.</p>
        <CButton color="secondary" variant="outline" size="sm" onClick={run} disabled={running}>
          {running ? "Running…" : "Run reminders now"}
        </CButton>
        {last ? (
          <div className="small text-medium-emphasis mt-2" role="status">
            {new Date(last.at).toLocaleTimeString()} · scanned {last.scanned} · due {last.due} · newly notified {last.notified}
          </div>
        ) : null}
      </CCardBody>
    </CCard>
  );
};

const EMPTY = { templateKey: "GENERAL_ANNOUNCEMENT", audience: "USER", userNames: "", title: "Milo", body: "", imageUrl: "" };

/** /dashboard/broadcast — send an announcement / service update to a user, several users or everyone. */
const BroadcastConsole = () => {
  const me = localStorage.getItem("username") || "";
  const [form, setForm] = useState({ ...EMPTY, userNames: me });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]); // [{ at, audience, title, summary }]

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const chooseTemplate = (key) => {
    const tpl = BROADCAST_TEMPLATES.find((t) => t.key === key);
    setForm((f) => ({ ...f, templateKey: key, title: f.title && !BROADCAST_TEMPLATES.some((t) => t.defaultTitle === f.title) ? f.title : tpl.defaultTitle }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validateBroadcast(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (form.audience === "ALL" && !window.confirm(`Send "${form.title.trim()}" to EVERY Milo user? This can't be undone.`)) return;
    setSending(true);
    try {
      const { summary } = await sendBroadcast(form);
      toast.success(`Sent — ${summary}`);
      setHistory((h) => [{ at: Date.now(), audience: form.audience === "ALL" ? "Everyone" : form.userNames, title: form.title.trim(), summary }, ...h].slice(0, 10));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <CContainer fluid className="py-3">
      <h4>Send a notification</h4>
      <CAlert color="info" className="small">
        Recipients get a push on their phones (where enabled) and an entry in their notification inbox. Send a test to yourself first.
      </CAlert>
      <CRow className="g-3">
        <CCol lg={7}>
          <CCard>
            <CCardBody>
              <CForm onSubmit={submit} noValidate>
                <CRow className="g-3">
                  <CCol md={6}>
                    <CFormLabel htmlFor="bc-type">Type</CFormLabel>
                    <CFormSelect id="bc-type" value={form.templateKey} onChange={(e) => chooseTemplate(e.target.value)} invalid={Boolean(errors.templateKey)} feedbackInvalid={errors.templateKey}>
                      {BROADCAST_TEMPLATES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </CFormSelect>
                  </CCol>
                  <CCol md={6}>
                    <CFormLabel htmlFor="bc-audience">Send to</CFormLabel>
                    <CFormSelect id="bc-audience" value={form.audience} onChange={(e) => set("audience", e.target.value)} invalid={Boolean(errors.audience)} feedbackInvalid={errors.audience}>
                      {Object.entries(AUDIENCES).map(([key, a]) => (
                        <option key={key} value={key}>
                          {a.label}
                        </option>
                      ))}
                    </CFormSelect>
                  </CCol>
                  {form.audience !== "ALL" ? (
                    <CCol xs={12}>
                      <CFormLabel htmlFor="bc-users">{form.audience === "USER" ? "userName" : "userNames (comma or space separated)"}</CFormLabel>
                      <CFormInput id="bc-users" value={form.userNames} onChange={(e) => set("userNames", e.target.value)} invalid={Boolean(errors.userNames)} feedbackInvalid={errors.userNames} />
                    </CCol>
                  ) : null}
                  <CCol xs={12}>
                    <CFormLabel htmlFor="bc-title">Title</CFormLabel>
                    <CFormInput id="bc-title" value={form.title} maxLength={MAX_TITLE} onChange={(e) => set("title", e.target.value)} invalid={Boolean(errors.title)} feedbackInvalid={errors.title} />
                  </CCol>
                  <CCol xs={12}>
                    <CFormLabel htmlFor="bc-body">Message</CFormLabel>
                    <CFormTextarea id="bc-body" rows={3} value={form.body} maxLength={MAX_BODY} onChange={(e) => set("body", e.target.value)} invalid={Boolean(errors.body)} feedbackInvalid={errors.body} />
                    <div className="small text-medium-emphasis">
                      {form.body.length}/{MAX_BODY}
                    </div>
                  </CCol>
                  <CCol xs={12}>
                    <CFormLabel htmlFor="bc-image">Image URL (optional, https)</CFormLabel>
                    <CFormInput id="bc-image" value={form.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} invalid={Boolean(errors.imageUrl)} feedbackInvalid={errors.imageUrl} />
                  </CCol>
                </CRow>
                <div className="d-flex gap-2 mt-3">
                  <CButton type="submit" color={form.audience === "ALL" ? "danger" : "primary"} disabled={sending}>
                    {sending ? "Sending…" : form.audience === "ALL" ? "Send to everyone" : "Send"}
                  </CButton>
                  {me ? (
                    <CButton type="button" color="secondary" variant="outline" disabled={sending} onClick={() => setForm((f) => ({ ...f, audience: "USER", userNames: me }))}>
                      Address to me (test)
                    </CButton>
                  ) : null}
                </div>
              </CForm>
            </CCardBody>
          </CCard>
        </CCol>
        <CCol lg={5}>
          <BookingRemindersCard />
          <CCard className="mb-3">
            <CCardBody>
              <div className="small text-medium-emphasis mb-2">Preview</div>
              <div className="border rounded p-2 d-flex gap-2" aria-label="Notification preview">
                {/^https:\/\//i.test(form.imageUrl.trim()) ? <img src={form.imageUrl.trim()} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8 }} /> : null}
                <div>
                  <strong>{form.title.trim() || "Title"}</strong>
                  <div className="small">{form.body.trim() || "Message"}</div>
                </div>
              </div>
            </CCardBody>
          </CCard>
          {history.length ? (
            <CCard>
              <CCardBody>
                <div className="small text-medium-emphasis mb-2">Sent this session</div>
                {history.map((h) => (
                  <div key={h.at} className="small mb-2">
                    <strong>{h.title}</strong> → {h.audience}
                    <div className="text-medium-emphasis">
                      {new Date(h.at).toLocaleTimeString()} · {h.summary}
                    </div>
                  </div>
                ))}
              </CCardBody>
            </CCard>
          ) : null}
        </CCol>
      </CRow>
    </CContainer>
  );
};

export default BroadcastConsole;
