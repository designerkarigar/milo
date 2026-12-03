import React from "react";
import { CBadge } from "@coreui/react";
import StatusBadge from "./StatusBadge";
import { HISTORY_INTERNAL, formatDateTime } from "../../../../utils/Functions/PetServices/petServicesRules";

const EVENT_LABELS = {
  SUBMITTED: "Submitted",
  RESUBMITTED: "Resubmitted",
  CREATED: "Started",
  BOOKED: "Booked",
  RESCHEDULED: "Rescheduled",
  NOTE: "Internal note",
  QUOTES_SHARED: "Quotes shared",
  QUOTES_REVISED: "Quotes revised",
  QUOTE_ACCEPTED: "Quote accepted",
  PAYMENT_RECORDED: "Payment recorded",
  POLICY_ISSUED: "Policy issued",
  SUPERSEDED: "Superseded by a renewal",
  AUTO_EXPIRED: "Expired automatically",
};

/** statusHistory, newest first. INTERNAL entries (staff-only notes) are marked; the owner never sees them. */
const StatusTimeline = ({ history }) => {
  const entries = [...(history || [])].sort((a, b) => Number(b.at) - Number(a.at));
  if (entries.length === 0) return <p className="text-medium-emphasis small mb-0">No history yet.</p>;
  return (
    <ol className="list-unstyled mb-0">
      {entries.map((entry, i) => {
        const internal = entry.visibility === HISTORY_INTERNAL;
        const moved = entry.from !== entry.to && entry.to;
        return (
          <li key={`${entry.at}-${i}`} className={`border-start ps-3 pb-2 ${internal ? "border-warning" : "border-secondary"}`}>
            <div className="small text-medium-emphasis">
              {formatDateTime(entry.at)} · {entry.by || "system"}
              {entry.role ? ` (${String(entry.role).toLowerCase()})` : ""}
            </div>
            <div>
              {entry.event ? <strong className="me-2">{EVENT_LABELS[entry.event] || entry.event}</strong> : null}
              {moved ? (
                <>
                  {entry.from ? <StatusBadge status={entry.from} /> : null}
                  {entry.from ? " → " : ""}
                  <StatusBadge status={entry.to} />
                </>
              ) : null}
              {internal ? (
                <CBadge color="warning" textColor="dark" className="ms-2">
                  Staff only
                </CBadge>
              ) : null}
            </div>
            {entry.note ? <div className="small">{entry.note}</div> : null}
          </li>
        );
      })}
    </ol>
  );
};

export default StatusTimeline;
