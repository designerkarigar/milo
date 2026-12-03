import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { deleteLostFoundReport } from "../LostFound/lostAndFoundApi";
import { fetchAllClaimsAsAdmin } from "../LostFound/lostFoundMatchRequestApi";
import { AdoptionUnavailableError, listAdoptionRequests } from "../Adoption/adoptionApi";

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

/** Counts per value of `field` (e.g. status) for the filter buttons. */
export const countBy = (rows, field) =>
  (rows || []).reduce((acc, r) => {
    const key = String(r?.[field] || "—").toUpperCase();
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
