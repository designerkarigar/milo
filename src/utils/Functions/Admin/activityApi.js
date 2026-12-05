import { apiClient, apiErrorMessage, assertOk, responseBody } from "../Api/apiClient";

/** Same limits as the backend (ADMIN_ACTIVITY_QUERY). */
export const ACTIVITY_PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Time windows offered in the filters (days back from now; null = the server default, last 90 days). */
export const ACTIVITY_RANGES = [
  { value: "1", label: "Last 24 hours", days: 1 },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
  { value: "90", label: "Last 90 days", days: null },
  { value: "365", label: "Last 12 months", days: 365 },
];

/** "What happened" value for every admin action (any action, entries marked adminAction). */
export const ADMIN_KIND = "ADMIN";

export const ACTIVITY_KINDS = [
  { value: "", label: "Everything" },
  { value: "LOGIN", label: "Sign-ins" },
  { value: "ADD", label: "Created" },
  { value: "UPDATE", label: "Edited" },
  { value: "DELETE", label: "Deleted" },
  { value: "ACCOUNT_SUSPENDED", label: "Refused (suspended)" },
  { value: ADMIN_KIND, label: "Admin actions" },
];

/** Query criteria for a "What happened" choice: admin actions are a flag on the entry, the rest are actions. */
export const activityKindFilters = (kind) => (kind === ADMIN_KIND ? { adminOnly: "true" } : { action: kind });

export const ACTIVITY_STATUSES = [
  { value: "", label: "Any result" },
  { value: "SUCCESS", label: "Succeeded" },
  { value: "FAILED", label: "Failed" },
  { value: "ABORTED", label: "Refused" },
];

const STATUS_BADGES = { SUCCESS: ["success", "OK"], FAILED: ["danger", "Failed"], ABORTED: ["warning", "Refused"], ERROR: ["danger", "Error"] };
/** [CoreUI color, label] for a result. */
export const activityStatusBadge = (status) => STATUS_BADGES[status] || ["secondary", status || "—"];

const ACTION_LABELS = {
  LOGIN: "Signed in",
  ADD: "Created",
  UPDATE: "Edited",
  DELETE: "Deleted",
  FETCH: "Viewed",
  ACCOUNT_SUSPENDED: "Refused (suspended)",
  CLOSE_CLAIM: "Closed claim",
  sendMsgToAll: "Broadcast",
  sendCMsgToAll: "Broadcast",
  trigger: "Sent notification",
  // Dedicated (non-CRUD) actions; the description says which way it went (suspended / lifted, true / false, …).
  suspendUser: "Suspension",
  takeDownListing: "Took down listing",
  verify: "Verification",
  approve: "Approved",
  reject: "Rejected",
  block: "Blocked",
  updateStatus: "Changed status",
  create: "Created",
  delete: "Deleted",
  inbox: "Read notifications",
};
/** Short label for an entry's action; other dedicated actions are spelled out (e.g. cancelRequest → "cancel request"). */
export const activityActionLabel = (row) => {
  const action = row?.action;
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  if (!action || action === "unknown") return row?.oprType ? `Called ${row.oprType}` : "—";
  return action.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
};

const PROVIDERS = { phone: "Phone", "google.com": "Google", password: "Email & password", "apple.com": "Apple", "facebook.com": "Facebook", cognito: "Dashboard (Cognito)", anonymous: "Guest" };
export const loginProviderLabel = (provider) => PROVIDERS[provider] || provider || "—";
const PLATFORMS = { web: "Web", app: "Mobile app", android: "Android", ios: "iOS", unknown: "Unknown device" };
export const loginPlatformLabel = (platform) => PLATFORMS[platform] || platform || "—";

// Activity `entity` (a table) → where the dashboard shows that item.
const DETAIL_TYPES = { vets: "vets", creches: "creches", ngo: "ngo", services: "serviceProviders", places: "places" };
/** Dashboard link for the item an entry is about, or null. */
export const activityItemLink = (entity, reference) => {
  if (!entity || !reference) return null;
  if (entity === "user") return `/dashboard/manage_user?username=${encodeURIComponent(reference)}`;
  return DETAIL_TYPES[entity] ? `/dashboard/DetailPage?type=${DETAIL_TYPES[entity]}&uid=${encodeURIComponent(reference)}` : null;
};
/** Activity `entity` for a DetailPage type (the reverse of the map above). */
export const activityEntityForDetailType = (type) => Object.keys(DETAIL_TYPES).find((entity) => DETAIL_TYPES[entity] === type) || null;

/** Epoch-ms `from` for a range value (undefined = server default). */
export const rangeStart = (rangeValue, now = Date.now()) => {
  const range = ACTIVITY_RANGES.find((r) => r.value === rangeValue);
  return range?.days ? now - range.days * DAY_MS : undefined;
};

/**
 * GET /admin/activity — one page, newest first. `filters`: { userName, entity, entityReference, action, adminOnly, status, from, to }
 * (blank values are dropped). Resolves to { records, nextCursor }.
 */
export const fetchActivity = async (filters = {}, { cursor, limit = ACTIVITY_PAGE_SIZE } = {}) => {
  const params = { limit };
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") params[key] = typeof value === "string" ? value.trim() : value;
  });
  if (cursor) params.cursor = cursor;
  const fallback = "We couldn't load the activity log.";
  try {
    const response = assertOk(await apiClient.get("/admin/activity", { params }), fallback);
    const body = responseBody(response);
    return { records: Array.isArray(body?.record) ? body.record : [], nextCursor: body?.nextCursor || null };
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};
