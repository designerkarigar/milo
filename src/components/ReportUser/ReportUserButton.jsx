import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import styled from "styled-components";
import { StyledPlaceModal } from "../../pages/Places/styledComponent";
import { MAX_REASON_LENGTH, REPORT_CATEGORIES, reportUser, validateReport } from "../../utils/Functions/Users/reportUserApi";

const Actions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 14px;

  button {
    border-radius: 999px;
    padding: 8px 16px;
    font-weight: 800;
    font-family: Quicksand;
    cursor: pointer;
    border: 1px solid #b91c1c;
  }

  .send {
    background: #b91c1c;
    color: white;
  }

  .cancel {
    background: white;
    color: #334155;
    border-color: #cbd5e1;
  }

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

const ReportDialog = ({ userName, displayName, onClose }) => {
  const [form, setForm] = useState({ category: "", reason: "" });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const firstField = useRef(null);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !sending && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const submit = async (e) => {
    e.preventDefault();
    const found = validateReport(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      await reportUser(userName, form);
      toast.success("Thanks — our team will review your report.");
      onClose();
    } catch (error) {
      toast.error(error.message);
      setSending(false);
    }
  };

  return createPortal(
    <StyledPlaceModal>
      <div className="pm-overlay" role="presentation" onClick={() => !sending && onClose()}>
        <div className="pm-content" role="dialog" aria-modal="true" aria-labelledby="report-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="pm-close" aria-label="Close" onClick={onClose} disabled={sending}>
            ×
          </button>
          <h2 id="report-title">Report {displayName || "this user"}</h2>
          <p className="pm-row">Reports are private. The person you report isn't told who reported them.</p>
          <form onSubmit={submit} noValidate>
            <fieldset style={{ border: "none", padding: 0, margin: "12px 0" }}>
              <legend style={{ fontWeight: 800, marginBottom: 6 }}>What happened?</legend>
              {REPORT_CATEGORIES.map((c, i) => (
                <label key={c.value} style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0" }}>
                  <input ref={i === 0 ? firstField : null} type="radio" name="report-category" value={c.value} checked={form.category === c.value} onChange={() => setForm({ ...form, category: c.value })} />
                  {c.label}
                </label>
              ))}
              {errors.category ? (
                <em role="alert" style={{ color: "#b91c1c" }}>
                  {errors.category}
                </em>
              ) : null}
            </fieldset>
            <label htmlFor="report-reason" style={{ display: "block", fontWeight: 800 }}>
              Details {form.category === "OTHER" ? "*" : "(optional)"}
            </label>
            <textarea id="report-reason" rows={4} maxLength={MAX_REASON_LENGTH} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} style={{ width: "100%", boxSizing: "border-box", marginTop: 6 }} aria-invalid={Boolean(errors.reason)} />
            {errors.reason ? (
              <em role="alert" style={{ color: "#b91c1c" }}>
                {errors.reason}
              </em>
            ) : null}
            <Actions>
              <button type="submit" className="send" disabled={sending}>
                {sending ? "Sending…" : "Send report"}
              </button>
              <button type="button" className="cancel" onClick={onClose} disabled={sending}>
                Cancel
              </button>
            </Actions>
          </form>
        </div>
      </div>
    </StyledPlaceModal>,
    document.body
  );
};

/**
 * "Report" link for another user's content. Renders nothing for my own content or when the userName is unknown.
 * `className` lets the host page style the trigger like its other secondary actions.
 */
export const ReportUserButton = ({ userName, displayName, className = "pf-link", label = "Report" }) => {
  const [open, setOpen] = useState(false);
  const me = localStorage.getItem("username");
  if (!userName || userName === me) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {label}
      </button>
      {open ? <ReportDialog userName={userName} displayName={displayName} onClose={() => setOpen(false)} /> : null}
    </>
  );
};

export default ReportUserButton;
