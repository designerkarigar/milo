import { apiClient, apiErrorMessage, isMissingGatewayRoute, responseBody } from "../Api/apiClient";

/**
 * Pet registration + insurance backend: ONE gateway route `/petServices/{action}` (milo-api pet-services-router).
 * Every action has a fixed method; GET params go in the query string, the rest in a JSON body.
 * Replies are `{ status, message, record, ... }`; failures come back as HTTP 200 + `status: "error"` and carry, when
 * relevant, `allowedStatuses` (valid next moves), `errors[]` (per document) and `checklist[]`.
 */

/** Error that keeps the backend's structured details for the screens. */
export class PetServiceError extends Error {
  constructor(message, body = {}) {
    super(message || "Request failed.");
    this.name = "PetServiceError";
    this.allowedStatuses = Array.isArray(body.allowedStatuses) ? body.allowedStatuses : null;
    this.errors = Array.isArray(body.errors) ? body.errors : null;
    this.checklist = Array.isArray(body.checklist) ? body.checklist : null;
    this.details = body;
  }
}

/** HTTP method per action the dashboard calls (contract-tested against milo-commons PET_SERVICES_ACTIONS). */
export const PET_SERVICES_ACTION_METHODS = {
  // configuration
  listDocumentTypes: "get",
  saveDocumentType: "post",
  getAppSetting: "get",
  saveAppSetting: "put",
  listDocumentRequirements: "get",
  getDocumentUrl: "get",
  getPetServicesHealth: "get",
  listAppointmentTypes: "get",
  saveAppointmentType: "post",
  searchAppointmentCenters: "get",
  saveAppointmentCenter: "post",
  getAppointmentAvailability: "get",
  // appointments
  rescheduleAppointment: "put",
  updateAppointmentStatus: "put",
  listAppointments: "get",
  // registrations + queue
  listPetRegistrations: "get",
  getPetRegistration: "get",
  reviewPetRegistration: "put",
  claimWorkItem: "put",
  releaseWorkItem: "put",
  assignWorkItem: "put",
  getAgentQueueStats: "get",
  // insurance
  listInsuranceApplications: "get",
  getInsuranceApplication: "get",
  updateInsuranceApplicationStatus: "put",
  shareInsuranceQuote: "put",
  recordInsurancePayment: "put",
  createPolicyUploadUrl: "post",
  issueInsurancePolicy: "post",
  listInsurancePolicies: "get",
  getInsurancePolicy: "get",
};

/** Drops undefined / null / "" so optional filters are simply left out of the query string. */
export const cleanParams = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/**
 * Builds a caller for one action table ({ action: httpMethod }). The dashboard (staff) and the member pages (owners)
 * each have their own table, so neither can call the other's flows by accident.
 * The caller resolves with the whole reply body (`record` plus extras such as `canOpenDocuments`, `checklist`);
 * it rejects with a PetServiceError on `status: "error"` and on transport errors.
 */
export const createPetServiceCaller = (actionMethods) => async (action, { query, body } = {}) => {
  const method = Object.prototype.hasOwnProperty.call(actionMethods, action) ? actionMethods[action] : null;
  if (!method) throw new PetServiceError(`Unknown pet-services action ${action}.`);
  const url = `/petServices/${action}`;
  let response;
  try {
    response =
      method === "get"
        ? await apiClient.get(url, { params: cleanParams(query) })
        : await apiClient[method](url, body || {}, { params: cleanParams(query) });
  } catch (err) {
    if (isMissingGatewayRoute(err)) throw new PetServiceError("Pet services are not enabled on this API yet (missing /petServices route).");
    throw new PetServiceError(apiErrorMessage(err, "We couldn't reach the server."), err?.response?.data?.response || {});
  }
  const payload = responseBody(response) || {};
  if (payload.status !== "ok") throw new PetServiceError(payload.message || "Request failed.", payload);
  return payload;
};

/** Staff (dashboard) caller. */
export const callPetService = createPetServiceCaller(PET_SERVICES_ACTION_METHODS);

const recordOf = async (action, options) => (await callPetService(action, options)).record;
const listOf = async (action, options) => {
  const record = (await callPetService(action, options)).record;
  return Array.isArray(record) ? record : [];
};

// ─── Queue ────────────────────────────────────────────────────────────────────────────────────────
export const ENTITY_TYPES = { REGISTRATION: "PET_REGISTRATION", APPLICATION: "INSURANCE_APPLICATION", POLICY: "INSURANCE_POLICY", APPOINTMENT: "APPOINTMENT" };

export const getAgentQueueStats = () => recordOf("getAgentQueueStats");
export const claimWorkItem = (entityType, uid) => recordOf("claimWorkItem", { body: { entityType, uid } });
export const releaseWorkItem = (entityType, uid) => callPetService("releaseWorkItem", { body: { entityType, uid } });
export const assignWorkItem = (entityType, uid, agentUserName) => recordOf("assignWorkItem", { body: { entityType, uid, agentUserName: String(agentUserName || "").trim() } });

/** Queue filter → list query: `unassigned` | `mine` | `all` (+ status, paging). */
export const queueQuery = ({ scope = "all", me, status, pageNo = 0, pageSize = 20, userName, petId } = {}) =>
  cleanParams({
    unassigned: scope === "unassigned" ? "true" : undefined,
    assignedTo: scope === "mine" ? me : undefined,
    status,
    userName,
    petId,
    pageNo,
    pageSize,
  });

// ─── Registrations ────────────────────────────────────────────────────────────────────────────────
export const listPetRegistrations = (filters) => listOf("listPetRegistrations", { query: queueQuery(filters) });
export const getPetRegistration = async (uid) => {
  const payload = await callPetService("getPetRegistration", { query: { uid } });
  return { record: payload.record, canOpenDocuments: payload.canOpenDocuments === true };
};
/**
 * The pet's CURRENT certificate (isActiveRegistration), i.e. the one the backend checks before quotes — not necessarily the
 * one an application recorded at submit (a renewal creates a new record). → record | null
 */
export const getCurrentPetRegistration = async (petId) => {
  if (!petId) return null;
  const records = await listOf("listPetRegistrations", { query: { petId, pageNo: 0, pageSize: 100 } });
  return records.find((r) => r.isActiveRegistration === true) || null;
};
/** { status: VERIFIED|REJECTED|REVOKED, reason?, note?, documentReviews? } */
export const reviewPetRegistration = (uid, { status, reason, note, documentReviews }) =>
  recordOf("reviewPetRegistration", { body: cleanParams({ uid, status, reason, note, documentReviews: documentReviews?.length ? documentReviews : undefined }) });

// ─── Insurance applications ───────────────────────────────────────────────────────────────────────
export const listInsuranceApplications = (filters) => listOf("listInsuranceApplications", { query: queueQuery(filters) });
export const getInsuranceApplication = async (uid) => {
  const payload = await callPetService("getInsuranceApplication", { query: { uid } });
  return { record: payload.record, canOpenDocuments: payload.canOpenDocuments === true };
};
/** status: UNDER_REVIEW | DOCUMENTS_REQUESTED | REJECTED | SENT_TO_INSURER */
export const updateInsuranceApplicationStatus = (uid, { status, reason, note, documentReviews, insurerReference }) =>
  recordOf("updateInsuranceApplicationStatus", {
    body: cleanParams({ uid, status, reason, note, insurerReference, documentReviews: documentReviews?.length ? documentReviews : undefined }),
  });
export const shareInsuranceQuote = (uid, quotes, note) => recordOf("shareInsuranceQuote", { body: cleanParams({ uid, quotes, note }) });
export const recordInsurancePayment = (uid, payment) => recordOf("recordInsurancePayment", { body: cleanParams({ uid, ...payment }) });
export const createPolicyUploadUrl = (uid, documentTypeCode, contentType) => recordOf("createPolicyUploadUrl", { body: { uid, documentTypeCode, contentType } });
export const issueInsurancePolicy = async (uid, { policyNumber, startDate, endDate, documents }) => {
  const payload = await callPetService("issueInsurancePolicy", { body: { uid, policyNumber, startDate, endDate, documents: documents || [] } });
  return { record: payload.record, policy: payload.policy || null };
};
export const getInsurancePolicy = (uid) => recordOf("getInsurancePolicy", { query: { uid } });

/**
 * Uploads one policy file through a 5-minute signed link (dashboard users have no Firebase session).
 * The PUT must carry exactly the signed headers (content type + size cap). → storagePath
 */
export const uploadPolicyDocument = async (applicationUid, documentTypeCode, file, fetchImpl = fetch) => {
  const link = await createPolicyUploadUrl(applicationUid, documentTypeCode, file.type);
  if (link.maxSizeMB && file.size > link.maxSizeMB * 1024 * 1024) throw new PetServiceError(`${file.name} is larger than ${link.maxSizeMB} MB.`);
  const response = await fetchImpl(link.uploadUrl, { method: link.method || "PUT", headers: link.headers || {}, body: file });
  if (!response.ok) throw new PetServiceError(`Upload of ${file.name} failed (HTTP ${response.status}). Try again.`);
  return link.storagePath;
};

// ─── Appointments ─────────────────────────────────────────────────────────────────────────────────
/** Staff day view: centerId + [from, to] epoch ms, oldest first. */
export const listAppointments = ({ centerId, from, to, status, pageNo = 0, pageSize = 100 } = {}) =>
  listOf("listAppointments", { query: { centerId, from, to, status, pageNo, pageSize, sortOrder: "asc" } });
export const updateAppointmentStatus = (uid, status, { note, internal } = {}) =>
  recordOf("updateAppointmentStatus", { body: cleanParams({ uid, status, note, visibility: internal ? "INTERNAL" : undefined }) });
export const rescheduleAppointment = (uid, date, slotStart) => recordOf("rescheduleAppointment", { body: { uid, date, slotStart } });
export const getAppointmentAvailability = (centerId, appointmentType, from, days = 7) =>
  recordOf("getAppointmentAvailability", { query: { centerId, appointmentType, from, days } });

// ─── Documents ────────────────────────────────────────────────────────────────────────────────────
/** 5-minute signed read link. Agents must name the record the document belongs to. → { url, expiresAt, contentType } */
export const getDocumentUrl = (path, entityType, uid) => recordOf("getDocumentUrl", { query: { path, entityType, uid } });
export const listDocumentRequirements = (process) => listOf("listDocumentRequirements", { query: { process } });

// ─── Admin configuration ──────────────────────────────────────────────────────────────────────────
export const getPetServicesHealth = () => recordOf("getPetServicesHealth");
export const listDocumentTypes = (status) => listOf("listDocumentTypes", { query: { status } });
export const saveDocumentType = (fields) => recordOf("saveDocumentType", { body: fields });
export const requirementsKey = (process) => `DOCUMENT_REQUIREMENTS.${process}`;
/** → { key, value (list or null), version } */
export const getDocumentRequirementsSetting = (process) => recordOf("getAppSetting", { query: { key: requirementsKey(process) } });
export const saveDocumentRequirementsSetting = (process, value, expectedVersion) =>
  recordOf("saveAppSetting", { body: { key: requirementsKey(process), value, expectedVersion } });
/** Concurrent edit refused by saveAppSetting (optimistic version check). */
export const isVersionConflict = (err) => /changed by someone else/i.test(String(err?.message || ""));
export const listAppointmentTypes = (status) => listOf("listAppointmentTypes", { query: { status } });
export const saveAppointmentType = (fields) => recordOf("saveAppointmentType", { body: fields });
/** Admins get ACTIVE centers by default; INACTIVE needs its own call. */
export const searchAppointmentCenters = (query = {}) => listOf("searchAppointmentCenters", { query: { limit: 50, ...query } });
export const listAllAppointmentCenters = async () => {
  const [active, inactive] = await Promise.all([searchAppointmentCenters({ status: "ACTIVE" }), searchAppointmentCenters({ status: "INACTIVE" })]);
  return [...active, ...inactive].sort((a, b) => String(a.name).localeCompare(String(b.name)));
};
export const saveAppointmentCenter = (fields) => recordOf("saveAppointmentCenter", { body: fields });
