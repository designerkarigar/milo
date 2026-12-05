import { apiClient, apiErrorMessage, assertOk, isMissingGatewayRoute } from "../Api/apiClient";

function coerceList(payload) {
  if (payload == null) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload !== "object") return [];
  const o = payload;
  for (const k of ["requests", "items", "records", "list", "data", "rows", "claims"]) {
    if (Array.isArray(o[k])) return o[k];
  }
  return [];
}

function pickClaimRecord(response) {
  const d = response?.data;
  if (!d || typeof d !== "object") return null;
  if (d.record && typeof d.record === "object" && !Array.isArray(d.record)) return d.record;
  const res = d.response;
  if (res?.record && typeof res.record === "object" && !Array.isArray(res.record)) return res.record;
  if (res && typeof res === "object" && !Array.isArray(res)) return res;
  return d;
}

/** Extract claim rows from GET list responses ({ response: { record: [...] } } or similar). */
function pickClaimList(response) {
  const d = response?.data;
  if (!d || typeof d !== "object") return [];
  if (Array.isArray(d)) return d;
  if (Array.isArray(d.record)) return d.record;
  const res = d.response;
  if (res && Array.isArray(res.record)) return res.record;
  if (Array.isArray(res)) return res;
  return coerceList(d);
}

/**
 * Create a claim when a pet owner thinks a FOUND post may be their pet.
 * POST /v1/claim-requests
 * Body: { foundReportId, message, lostReportId? }
 */
export async function createFoundPetMatchRequest(foundReportId, body) {
  const foundId = String(foundReportId || body?.foundReportId || "").trim();
  if (!foundId) throw new Error("Missing found report id");

  const payload = {
    foundReportId: foundId,
    message: String(body?.message || "").trim(),
  };
  const lostId = String(body?.lostReportId || body?.lostReportUid || "").trim();
  if (lostId) payload.lostReportId = lostId;

  const response = await apiClient.post("/claim-requests", payload, {
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });
  return pickClaimRecord(response);
}

/**
 * Claims received on pets you reported as FOUND (finder inbox).
 * GET /v1/claim-requests/received
 */
export async function fetchIncomingMatchRequests() {
  const response = await apiClient.get("/claim-requests/received", {
    headers: { Accept: "application/json" },
  });
  return pickClaimList(response);
}

/**
 * Admin oversight: every claim (GET /v1/claim-requests/received?scope=all — admins only, backend 2026-12-01).
 * Before that backend is deployed the parameter is ignored and only the admin's own received claims come back.
 */
export async function fetchAllClaimsAsAdmin() {
  const response = await apiClient.get("/claim-requests/received", { params: { scope: "all" }, headers: { Accept: "application/json" } });
  return pickClaimList(response);
}

/** Thrown by fetchSentMatchRequests when the API Gateway has no /claim-requests/sent route (dev, 2026-11-30). */
export class ClaimsSentUnavailableError extends Error {
  constructor() {
    super("Claims you've sent aren't available yet.");
    this.name = "ClaimsSentUnavailableError";
  }
}

/**
 * Claims you sent on other people's FOUND posts (claimant view, read-only: only the finder can change
 * a claim's status). GET /v1/claim-requests/sent
 * API Gateway answers 403 "Missing Authentication Token" for a route it doesn't have — surfaced as
 * ClaimsSentUnavailableError so the page can say so instead of showing an auth error.
 */
export async function fetchSentMatchRequests() {
  try {
    const response = await apiClient.get("/claim-requests/sent", { headers: { Accept: "application/json" } });
    return pickClaimList(response);
  } catch (error) {
    if (isMissingGatewayRoute(error)) throw new ClaimsSentUnavailableError();
    throw error;
  }
}

/** @param {"ACCEPTED"|"REJECTED"} status */
function assertClaimStatus(status) {
  const u = String(status || "").trim().toUpperCase();
  if (u === "ACCEPTED" || u === "REJECTED") return u;
  throw new Error("Invalid claim status");
}

/**
 * Update claim status (finder only). Same endpoint for accept and reject.
 * PATCH /v1/claim-requests/:claimId
 * Body: { status: "ACCEPTED" } | { status: "REJECTED" }
 * @param {string} claimId — claim `_id` from POST create or GET /claim-requests/received
 */
export async function patchClaimRequestStatus(claimId, status) {
  const id = String(claimId || "").trim();
  if (!id) throw new Error("Missing claim id");
  const normalizedStatus = assertClaimStatus(status);

  const response = await apiClient.patch(
    `/claim-requests/${encodeURIComponent(id)}`,
    { status: normalizedStatus },
    {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    }
  );
  return pickClaimRecord(response);
}

export const CLAIM_CLOSE_REASON_MAX = 500;

/**
 * Trust & Safety: an admin closes a PENDING or ACCEPTED claim (status → CANCELLED, final). The reason is
 * required and shown to both parties, who are notified. PATCH /v1/claim-requests/{id} { status, reason }
 */
export async function closeClaimAsAdmin(claimId, reason) {
  const id = String(claimId || "").trim();
  if (!id) throw new Error("Missing claim id");
  const text = String(reason || "").trim();
  if (!text) throw new Error("Give a reason for closing this claim.");
  if (text.length > CLAIM_CLOSE_REASON_MAX) throw new Error(`Keep the reason under ${CLAIM_CLOSE_REASON_MAX} characters.`);
  const fallback = "We couldn't close this claim.";
  try {
    const response = await apiClient.patch(`/claim-requests/${encodeURIComponent(id)}`, { status: "CANCELLED", reason: text });
    assertOk(response, fallback);
    return pickClaimRecord(response);
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
}

/** Finder accepts a PENDING claim. */
export function acceptMatchRequest(claimId) {
  return patchClaimRequestStatus(claimId, "ACCEPTED");
}

/** Finder rejects a PENDING claim. */
export function rejectMatchRequest(claimId) {
  return patchClaimRequestStatus(claimId, "REJECTED");
}

/** Pull a human-readable error from claim API responses. */
export function parseClaimApiError(error) {
  const d = error?.response?.data;
  if (!d) return String(error?.message || error || "Something went wrong.");
  if (typeof d.message === "string" && d.message.trim()) return d.message.trim();
  const nested = d.response;
  if (nested && typeof nested.message === "string" && nested.message.trim()) return nested.message.trim();
  return String(error?.message || error || "Something went wrong.");
}
