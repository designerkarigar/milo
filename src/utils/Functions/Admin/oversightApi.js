import { apiClient, apiErrorMessage, assertOk, responseBody } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { closeLostFoundReport, deleteLostFoundReport } from "../LostFound/lostAndFoundApi";
import { closeClaimAsAdmin, fetchAllClaimsAsAdmin } from "../LostFound/lostFoundMatchRequestApi";
import { AdoptionUnavailableError, fetchAdoptablePets, listAdoptionRequests, updateAdoptionStatus } from "../Adoption/adoptionApi";

/**
 * Admin oversight of Lost & Found reports, found-pet claims and adoption requests.
 * Each loader returns { rows, unavailable? } so one missing gateway route doesn't break the page.
 */
const byNewest = (field) => (a, b) => Number(b[field] || b.crdt || 0) - Number(a[field] || a.crdt || 0);

export const LF_STATUSES = ["LOST", "FOUND", "REUNITED", "RESOLVED"];

export const loadLostFoundReports = async () => ({
  rows: (await fetchEntireCollection("/lostAndFound")).filter((r) => r?.uid).sort(byNewest("reportedAt")),
});

export const loadClaims = async () => ({ rows: (await fetchAllClaimsAsAdmin()).filter(Boolean).sort(byNewest("createdAt")) });

export const loadAdoptionRequests = async () => {
  try {
    return { rows: await listAdoptionRequests("all") };
  } catch (err) {
    if (err instanceof AdoptionUnavailableError) return { rows: [], unavailable: "The /manageAdoption route isn't on the API gateway yet." };
    throw err;
  }
};

export const removeLostFoundReport = (uid) => deleteLostFoundReport(uid);

/** Every sighting on every L&F report (admin read through the generic /crud route; there is no /sightings list route). */
export const loadSightings = async () => ({
  rows: (await fetchEntireCollection("/crud/sightings")).filter((r) => r?.uid).sort(byNewest("seenAt")),
});

/** Permanently deletes a sighting (spam, abuse, wrong report). Generic DELETE — owner or admin. */
export const removeSighting = async (uid) => {
  try {
    assertOk(await apiClient.delete(`/crud/sightings/${encodeURIComponent(uid)}`), "We couldn't delete this sighting.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't delete this sighting."));
  }
};

/** Pets currently listed for adoption, newest change first. */
export const loadAdoptionListings = async () => ({ rows: (await fetchAdoptablePets()).sort(byNewest("upddt")) });

export const TAKE_DOWN_REASON_MAX = 500;

/**
 * Takes a fake / abusive pet off the adoption list: PUT /manageAdoption/takeDownListing?petId&reason (admin). The pet
 * profile is kept, open requests are closed and the owner + adopters are notified. Resolves { closedRequests }.
 */
export const takeDownAdoptionListing = async (petId, reason) => {
  const fallbackMessage = "We couldn't take this listing down.";
  let body;
  try {
    const response = await apiClient.put("/manageAdoption/takeDownListing", null, { params: { petId, reason } });
    body = responseBody(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
  if (body?.status !== "ok") throw new Error(body?.message || fallbackMessage);
  return { closedRequests: Number(body.record?.closedRequests) || 0 };
};

/**
 * Trust & Safety row actions. Each entity lists which statuses an admin may still act on; the backend
 * enforces the same rules (owner-or-admin L&F write, admin claim close, admin adoption transitions).
 */
export const REPORT_CLOSABLE = ["LOST", "FOUND", "ACTIVE"];
export const CLAIM_CLOSABLE = ["PENDING", "ACCEPTED"];
/** Adoption: PENDING → REJECTED ("Reject"), ACCEPTED → WITHDRAWN ("Cancel adoption"). Both parties are notified. */
export const ADOPTION_ADMIN_ACTIONS = {
  PENDING: { label: "Reject", status: "REJECTED", confirm: "Reject this adoption request? Both the adopter and the owner are notified.", done: "Request rejected." },
  ACCEPTED: { label: "Cancel adoption", status: "WITHDRAWN", confirm: "Cancel this accepted adoption? Both the adopter and the owner are notified.", done: "Adoption cancelled." },
};

export const isStatusIn = (row, statuses) => statuses.includes(String(row?.status || "").toUpperCase());

export const closeReport = (uid) => closeLostFoundReport(uid);
export const closeClaim = (claimId, reason) => closeClaimAsAdmin(claimId, reason);
export const setAdoptionStatus = (uid, status) => updateAdoptionStatus(uid, status);

/** Counts per value of `field` (e.g. status) for the filter buttons. */
export const countBy = (rows, field) =>
  (rows || []).reduce((acc, r) => {
    const key = String(r?.[field] || "—").toUpperCase();
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
