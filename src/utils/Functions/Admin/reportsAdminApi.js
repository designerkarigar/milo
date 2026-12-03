import { apiClient, apiErrorMessage, assertOk } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { REPORT_CATEGORIES } from "../Users/reportUserApi";

/**
 * Admin queue for user reports (`/reportUser`). Admins read every report; triage sets `status` + `adminNote`
 * (the backend stamps reviewedBy/reviewedAt and refuses any other field once the 2026-12-01 fix is deployed).
 * Reports created before triage existed have no status → OPEN.
 */
export const REPORT_STATUS = {
  OPEN: { label: "Open", color: "warning" },
  ACTIONED: { label: "Actioned", color: "success" },
  DISMISSED: { label: "Dismissed", color: "secondary" },
};

export const categoryLabel = (value) => REPORT_CATEGORIES.find((c) => c.value === value)?.label || value || "—";
export const statusOf = (report) => (REPORT_STATUS[report?.status] ? report.status : "OPEN");

export const fetchAllReports = async () => (await fetchEntireCollection("/reportUser")).filter((r) => r?.uid && r.toUserName);

/**
 * Reports grouped by the reported user, users with open reports first (then by report count, newest).
 * [{ userName, reports (newest first), open, total, categories: { value: count }, latestAt }]
 */
export const groupReportsByUser = (reports) => {
  const byUser = new Map();
  (reports || []).forEach((r) => {
    if (!byUser.has(r.toUserName)) byUser.set(r.toUserName, []);
    byUser.get(r.toUserName).push(r);
  });
  return [...byUser.entries()]
    .map(([userName, list]) => {
      const sorted = [...list].sort((a, b) => Number(b.reportedAt || 0) - Number(a.reportedAt || 0));
      const categories = {};
      sorted.forEach((r) => {
        categories[r.category] = (categories[r.category] || 0) + 1;
      });
      return { userName, reports: sorted, open: sorted.filter((r) => statusOf(r) === "OPEN").length, total: sorted.length, categories, latestAt: Number(sorted[0]?.reportedAt || 0) };
    })
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || b.total - a.total || b.latestAt - a.latestAt);
};

export const triageReport = async (uid, { status, adminNote }) => {
  if (!REPORT_STATUS[status]) throw new Error("Unknown status.");
  try {
    const response = await apiClient.put(`/reportUser/${encodeURIComponent(uid)}`, { status, adminNote: String(adminNote || "").trim() });
    assertOk(response, "We couldn't update this report.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't update this report."));
  }
};
