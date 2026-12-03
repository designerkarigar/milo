import React from "react";
import { CBadge } from "@coreui/react";
import { statusStyle } from "../../../../utils/Functions/PetServices/petServicesRules";

/** One status → label + colour, shared by registrations, applications, appointments and document reviews. */
const StatusBadge = ({ status, className = "" }) => {
  const { label, color } = statusStyle(status);
  return (
    <CBadge color={color} textColor={color === "light" ? "dark" : undefined} className={className}>
      {label}
    </CBadge>
  );
};

export default StatusBadge;
