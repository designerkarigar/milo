import React, { useState } from "react";
import { CButton, CCard, CCardBody, CContainer, CForm, CFormInput, CFormSelect } from "@coreui/react";
import ActivityTable from "../components/Activity/ActivityTable";

// Activity `entity` values an admin is likely to look up (the collection the action touched).
const ITEM_TYPES = [
  ["", "Any item"],
  ["user", "User account"],
  ["pets", "Pet"],
  ["bookings", "Booking"],
  ["vets", "Vet"],
  ["creches", "Day care"],
  ["services", "Pet service"],
  ["ngo", "NGO"],
  ["places", "Place"],
  ["market", "Pet shop"],
  ["lostAndFound", "Lost & Found"],
  ["adoption_request", "Adoption request"],
];

/**
 * /dashboard/activity — the whole activity log: sign-ins, changes, admin actions and support-view lookups, filterable
 * by who, by item and by kind. Text filters apply on "Apply" (not per keystroke).
 */
const ActivityLog = () => {
  const [draft, setDraft] = useState({ userName: "", entity: "", entityReference: "" });
  const [applied, setApplied] = useState({});
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  const apply = (e) => {
    e.preventDefault();
    const next = {};
    if (draft.userName.trim()) next.userName = draft.userName.trim();
    if (draft.entity) {
      next.entity = draft.entity;
      if (draft.entityReference.trim()) next.entityReference = draft.entityReference.trim();
    }
    setApplied(next);
  };
  const clear = () => {
    setDraft({ userName: "", entity: "", entityReference: "" });
    setApplied({});
  };

  return (
    <CContainer fluid className="py-3">
      <h4>Activity log</h4>
      <p className="text-medium-emphasis small">
        Sign-ins, changes, admin actions and support-view lookups, newest first. Plain browsing isn't recorded.
      </p>
      <CCard className="mb-3">
        <CCardBody>
          <CForm className="d-flex flex-wrap gap-2 align-items-end" onSubmit={apply}>
            <CFormInput size="sm" style={{ maxWidth: 240 }} aria-label="Who (userName)" placeholder="Who (userName)" value={draft.userName} onChange={set("userName")} />
            <CFormSelect size="sm" style={{ maxWidth: 180 }} aria-label="Item type" value={draft.entity} onChange={set("entity")}>
              {ITEM_TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </CFormSelect>
            <CFormInput
              size="sm"
              style={{ maxWidth: 240 }}
              aria-label="Item id"
              placeholder={draft.entity ? "Item id (optional)" : "Pick an item type first"}
              disabled={!draft.entity}
              value={draft.entityReference}
              onChange={set("entityReference")}
            />
            <CButton size="sm" color="primary" type="submit">
              Apply
            </CButton>
            <CButton size="sm" color="secondary" variant="outline" onClick={clear}>
              Clear
            </CButton>
          </CForm>
        </CCardBody>
      </CCard>
      <CCard>
        <CCardBody>
          <ActivityTable label="Activity log" filters={applied} />
        </CCardBody>
      </CCard>
    </CContainer>
  );
};

export default ActivityLog;
