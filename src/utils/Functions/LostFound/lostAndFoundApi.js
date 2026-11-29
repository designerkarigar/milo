import { apiClient, unwrapRecord } from "../Api/apiClient";

/**
 * GET /lostAndFound sometimes returns:
 * - an array of rows,
 * - a single document,
 * - or buckets such as `{ lost: [...], found: [...] }`.
 */
export function coerceLostFoundRecordList(record) {
  if (record == null) return [];
  if (Array.isArray(record)) return record;
  if (typeof record !== "object") return [];

  const buckets = record;
  const merged = [];
  const seen = new Set();

  const stableRowKey = (row) => {
    if (!row || typeof row !== "object") return "";
    const id = row.uid ?? row.id;
    if (id != null && String(id).trim()) return `id:${String(id)}`;
    const mid = row._id;
    if (mid != null && typeof mid === "object" && mid.$oid != null) return `oid:${mid.$oid}`;
    if (mid != null) return `mid:${String(mid)}`;
    return "";
  };

  const pushUnique = (row) => {
    if (!row || typeof row !== "object") return;
    const k = stableRowKey(row);
    if (k) {
      if (seen.has(k)) return;
      seen.add(k);
    }
    merged.push(row);
  };

  [
    buckets.all,
    buckets.data,
    buckets.records,
    buckets.list,
    buckets.items,
    buckets.lost,
    buckets.found,
    buckets.lostReports,
    buckets.foundReports,
  ].forEach((arr) => {
    if (Array.isArray(arr)) arr.forEach(pushUnique);
  });

  if (merged.length) return merged;

  const looksLikeDoc =
    Object.prototype.hasOwnProperty.call(buckets, "status") ||
    Object.prototype.hasOwnProperty.call(buckets, "_id") ||
    Object.prototype.hasOwnProperty.call(buckets, "uid") ||
    Array.isArray(buckets.photos);
  if (looksLikeDoc) return [buckets];

  return [];
}

function cleanParams(params = {}) {
  return Object.entries(params || {}).reduce((acc, [key, value]) => {
    if (value == null) return acc;
    const stringValue = String(value).trim();
    if (!stringValue) return acc;
    acc[key] = stringValue;
    return acc;
  }, {});
}

/**
 * Community browse/search over ALL reports.
 * `useQueryFilter=true` is always sent: without it the backend scopes a signed-in
 * user's GET to their own reports only.
 */
export async function fetchLostAndFound(params = {}) {
  const response = await apiClient.get("/lostAndFound", {
    params: { ...cleanParams(params), useQueryFilter: true },
    optionalAuth: true,
  });
  return coerceLostFoundRecordList(unwrapRecord(response));
}

/** Reports created by the signed-in user (backend scopes the un-filtered GET to the caller). */
export async function fetchMyLostAndFoundReports(params = {}) {
  const response = await apiClient.get("/lostAndFound", {
    params: { ...cleanParams(params), useQueryFilter: false },
  });
  return coerceLostFoundRecordList(unwrapRecord(response));
}

const OWN_REPORT_FILTER_KEYS = ["status", "petType", "breed", "color", "gender", "country", "state", "city"];

const fieldValue = (record, key) => record?.[key] ?? record?.location?.[key] ?? record?._loc?.[key];

/** Same semantics as the backend's L&F query filters: case-insensitive exact match per field. */
const matchesReportFilters = (record, params) =>
  OWN_REPORT_FILTER_KEYS.every((key) => {
    const wanted = params[key];
    if (wanted == null || String(wanted).trim() === "") return true;
    return String(fieldValue(record, key) ?? "").trim().toLowerCase() === String(wanted).trim().toLowerCase();
  });

const reportKey = (record) => record?.uid ?? record?.id ?? null;

/**
 * Community browse for a signed-in user: everyone's reports AND the user's own.
 *
 * With `useQueryFilter=true` the backend excludes the caller's own reports (`userName != me`),
 * so on the first page the caller's own matching reports are fetched separately and merged in.
 * Radius searches skip the merge: that backend path does not exclude the caller.
 */
export async function fetchLostAndFoundBrowse(params = {}) {
  const isFirstPage = !Number(params.pageNo);
  const isRadiusSearch = params.radius != null && String(params.radius).trim() !== "";
  if (!isFirstPage || isRadiusSearch) return fetchLostAndFound(params);

  // Both requests in parallel; own reports are best-effort so the community list still renders.
  const [others, ownReports] = await Promise.all([
    fetchLostAndFound(params),
    fetchMyLostAndFoundReports().catch(() => []),
  ]);
  const mine = ownReports.filter((record) => matchesReportFilters(record, params));

  const seen = new Set();
  return [...mine, ...others].filter((record) => {
    const key = reportKey(record);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** One report by its `uid` (GET /lostAndFound/{uid}); null when not found. */
export async function fetchLostAndFoundById(reportUid) {
  const id = String(reportUid || "").trim();
  if (!id) return null;
  const response = await apiClient.get(`/lostAndFound/${encodeURIComponent(id)}`, {
    optionalAuth: true,
  });
  const list = coerceLostFoundRecordList(unwrapRecord(response));
  return list[0] || null;
}

// POST create (JSON body per backend contract)
export async function createLostAndFound(payload = {}) {
  const response = await apiClient.post("/lostAndFound", payload);
  return coerceLostFoundRecordList(unwrapRecord(response));
}

/**
 * Owner marks a lost report as reunited.
 *
 * PATCH `{BaseUrl}/lostAndFound/:reportUid/reunited` — same `BaseUrl` as other lostAndFound APIs.
 * Request body is optional: include `reunionMessage` and/or `reunionPhoto` only when set; otherwise `{}`.
 *
 * Example (Windows cmd / PowerShell):
 * ```bash
 * curl.exe -sS -X PATCH "https://st40k7zbg3.execute-api.ap-south-1.amazonaws.com/v1/lostAndFound/REPORT_UID_HERE/reunited" ^
 *   -H "accept: application/json" ^
 *   -H "content-type: application/json" ^
 *   -H "token: YOUR_JWT_OR_MILO_TOKEN_HERE" ^
 *   -d "{\"reunionMessage\":\"Thank you everyone for helping us find Rosy.\",\"reunionPhoto\":\"https://example.com/optional-photo.jpg\"}"
 * ```
 *
 * @param {string} reportUid — Report id in the path (`REPORT_UID_HERE`).
 * @param {{ reunionMessage?: string, reunionPhoto?: string, reunionPhotoUrl?: string }} [options] — Both optional; `reunionPhotoUrl` is accepted as an alias for `reunionPhoto` (wire name in JSON is `reunionPhoto`).
 * @returns {Promise<object|null>} Updated record when the API returns one, otherwise null.
 */
export async function markLostReportReunited(reportUid, options = {}) {
  const id = String(reportUid || "").trim();
  if (!id) throw new Error("Missing report id");

  const reunionMessage = String(options.reunionMessage || "").trim();
  const reunionPhoto = String(options.reunionPhoto || options.reunionPhotoUrl || "").trim();

  const body = {};
  if (reunionMessage) body.reunionMessage = reunionMessage;
  if (reunionPhoto) body.reunionPhoto = reunionPhoto;

  const response = await apiClient.patch(`/lostAndFound/${encodeURIComponent(id)}/reunited`, body, {
    headers: {
      "Content-Type": "application/json",
      accept: "application/json",
    },
  });

  const raw = unwrapRecord(response);
  const list = coerceLostFoundRecordList(raw);
  if (list.length) return list[0];
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  return null;
}
