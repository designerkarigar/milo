import React from "react";
import { statusStyle } from "../../utils/Functions/PetServices/petServicesRules";

const SOURCE_LABELS = { APPOINTMENT: "Appointment", PET_REGISTRATION: "Registration", INSURANCE_APPLICATION: "Insurance" };
const EVENT_LABELS = {
  BOOKED: "booked",
  RESCHEDULED: "rescheduled",
  SUBMITTED: "submitted",
  RESUBMITTED: "resubmitted",
  CREATED: "started",
  QUOTES_SHARED: "quotes shared",
  QUOTES_REVISED: "quotes revised",
  QUOTE_ACCEPTED: "quote accepted",
  PAYMENT_RECORDED: "premium received",
  POLICY_ISSUED: "policy issued",
  SUPERSEDED: "replaced by a renewal",
};

/** What happened so far (server timeline: owner-visible status changes, oldest first). Shown newest first. */
export const JourneyTimeline = ({ timeline }) => {
  if (!timeline?.length) return null;
  return (
    <ol className="pc-timeline" aria-label="History">
      {[...timeline].reverse().map((entry) => (
        <li key={`${entry.recordId}-${entry.at}-${entry.to}`}>
          <strong>{SOURCE_LABELS[entry.source] || entry.source}</strong>: {EVENT_LABELS[entry.event] || statusStyle(entry.to).label.toLowerCase()}
          {entry.note ? <span className="pc-muted"> — {entry.note}</span> : null}
          <div className="pc-muted" style={{ fontSize: "0.82rem" }}>
            {new Date(Number(entry.at)).toLocaleString()}
          </div>
        </li>
      ))}
    </ol>
  );
};

export default JourneyTimeline;
