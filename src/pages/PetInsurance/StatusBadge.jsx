import React from "react";
import { statusStyle } from "../../utils/Functions/PetServices/petServicesRules";

// statusStyle colours (shared with the dashboard) → member-page badge tones.
const TONE = { success: "ok", primary: "info", info: "info", warning: "warn", danger: "bad" };

/** Status pill for appointments, certificates, applications and policies (labels from petServicesRules). */
export const StatusBadge = ({ status }) => {
  const style = statusStyle(status);
  return <span className={`pc-badge ${TONE[style.color] || ""}`}>{style.label}</span>;
};

export default StatusBadge;
