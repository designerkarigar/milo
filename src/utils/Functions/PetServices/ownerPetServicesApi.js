import { ref, uploadBytes } from "firebase/storage";
import { auth, privateDocsStorage } from "../../../firebase";
import { loggedInUser } from "../Users/loggedInUser";
import { PetServiceError, cleanParams, createPetServiceCaller } from "./petServicesApi";
import { documentStoragePath, validateFileForRequirement } from "./ownerJourneyRules";

/**
 * Pet owner side of /petServices (member pages: registration appointment, certificate, insurance).
 * Own action table: owners call these; staff-only actions (review, quotes, payments, policies…) are not here, and the
 * dashboard's table has none of these owner flows (see petServicesContract.test.js).
 */
export const OWNER_ACTION_METHODS = {
  // journey + documents
  getPetInsuranceJourney: "get",
  listDocumentRequirements: "get",
  checkDocuments: "post",
  getDocumentUrl: "get",
  // appointments
  listAppointmentTypes: "get",
  searchAppointmentCenters: "get",
  getAppointmentAvailability: "get",
  getAppointmentRequirements: "get",
  bookAppointment: "post",
  rescheduleAppointment: "put",
  updateAppointmentStatus: "put",
  listAppointments: "get",
  // registration certificates
  submitPetRegistration: "post",
  resubmitPetRegistration: "put",
  listPetRegistrations: "get",
  getPetRegistration: "get",
  // insurance
  createInsuranceDraft: "post",
  updateInsuranceDraft: "put",
  submitInsuranceApplication: "put",
  withdrawInsuranceApplication: "put",
  acceptInsuranceQuote: "put",
  listInsuranceApplications: "get",
  getInsuranceApplication: "get",
  listInsurancePolicies: "get",
  getInsurancePolicy: "get",
};

export const callOwnerService = createPetServiceCaller(OWNER_ACTION_METHODS);

const recordOf = async (action, options) => (await callOwnerService(action, options)).record;
const listOf = async (action, options) => {
  const record = await recordOf(action, options);
  return Array.isArray(record) ? record : [];
};

// ─── Journey ──────────────────────────────────────────────────────────────────────────────────────
/** → { petId, petName, registration: {stage, …}, insurance: {stage, …}, nextActions[], timeline[] } */
export const getPetJourney = (petId) => recordOf("getPetInsuranceJourney", { query: { petId } });

// ─── Documents ────────────────────────────────────────────────────────────────────────────────────
/** Process → requirement list (label, required, maxFiles, allowedMimeTypes, maxSizeMB, maxAgeDays, scope). */
export const listDocumentRequirements = (process) => listOf("listDocumentRequirements", { query: { process } });
/** 5-minute signed read link. For documents on a record (e.g. a policy) pass its entityType + uid. */
export const getDocumentUrl = (path, entityType, uid) => recordOf("getDocumentUrl", { query: { path, entityType, uid } });

// One /loggedInUser lookup per signed-in Firebase user (keyed by uid, so another sign-in in the same tab looks up again).
let ownerFolder = { uid: null, promise: null };
/**
 * The member's folder id in the private bucket: `_idpUserName` from /loggedInUser (the backend checks documents
 * against it). For a Firebase member it is their Firebase uid, which is also what the storage rules allow.
 */
export const getDocumentOwnerId = async () => {
  const firebaseUid = auth.currentUser?.uid;
  if (!firebaseUid) throw new PetServiceError("Sign in with your Milo account (email, phone, Google or Facebook) to upload documents.");
  if (ownerFolder.uid !== firebaseUid || !ownerFolder.promise) {
    const promise = loggedInUser().then((profile) => profile?._idpUserName || null);
    ownerFolder = { uid: firebaseUid, promise };
    promise.catch(() => {
      if (ownerFolder.promise === promise) ownerFolder = { uid: null, promise: null }; // retry next time
    });
  }
  const idpUserName = await ownerFolder.promise;
  if (!idpUserName || idpUserName !== firebaseUid) {
    ownerFolder = { uid: null, promise: null };
    throw new PetServiceError("We couldn't match your sign-in to your Milo account. Sign out, sign in again and retry.");
  }
  return idpUserName;
};
/** Forget the cached folder id (tests). */
export const resetDocumentOwner = () => {
  ownerFolder = { uid: null, promise: null };
};

/** Firebase Storage failure → message for the member (never the raw SDK text, which names the storage path). */
export const storageUploadMessage = (err) => {
  switch (err?.code) {
    case "storage/unauthorized":
      return "The upload was refused. Check the file type and size, then sign in again and retry.";
    case "storage/canceled":
      return "Upload cancelled.";
    case "storage/quota-exceeded":
      return "We can't take uploads right now. Please try again later.";
    case "storage/unauthenticated":
      return "Your sign-in expired. Sign in again and retry.";
    default:
      return "The upload failed. Check your connection and try again.";
  }
};

/**
 * Uploads one file for a requirement to the member's private folder and returns the reference to send with the
 * operation: { documentTypeCode, storagePath, issuedAt?, fileName }. The backend re-checks type, size and ownership.
 */
export const uploadPrivateDocument = async ({ file, requirement, process, petId, issuedAt }, upload = uploadBytes) => {
  const problem = validateFileForRequirement(file, requirement);
  if (problem) throw new PetServiceError(problem);
  const ownerId = await getDocumentOwnerId();
  const storagePath = documentStoragePath({ ownerId, process, petId, documentTypeCode: requirement.documentTypeCode, fileName: file.name, contentType: file.type });
  try {
    await upload(ref(privateDocsStorage, storagePath), file, { contentType: file.type });
  } catch (err) {
    throw new PetServiceError(storageUploadMessage(err));
  }
  const reference = { documentTypeCode: requirement.documentTypeCode, storagePath, fileName: file.name };
  if (issuedAt) reference.issuedAt = issuedAt;
  return reference;
};

/** References as the backend expects them (drops UI-only fields such as fileName / review results). */
export const toDocumentRefs = (documents) =>
  (documents || []).map((d) => cleanParams({ documentTypeCode: d.documentTypeCode, storagePath: d.storagePath, issuedAt: d.issuedAt }));

/** POST checkDocuments → { readyToSubmit, checklist, errors, documents } */
export const checkDocuments = (process, documents) => recordOf("checkDocuments", { body: { process, documents: toDocumentRefs(documents) } });

// ─── Appointments ─────────────────────────────────────────────────────────────────────────────────
export const listAppointmentTypes = () => listOf("listAppointmentTypes");
/** { appointmentType, lat?, long?, radiusKm?, city? } → centers (nearest first with distanceKm when lat/long given) */
export const searchAppointmentCenters = (query) => listOf("searchAppointmentCenters", { query: cleanParams({ limit: 20, ...query }) });
export const getAppointmentAvailability = (centerId, appointmentType, from, days = 7) => recordOf("getAppointmentAvailability", { query: { centerId, appointmentType, from, days } });
/** → { appointmentType, label, documentsMode, documents[], fee, cancelCutoffHours, minLeadHours } */
export const getAppointmentRequirements = (centerId, appointmentType) => recordOf("getAppointmentRequirements", { query: { centerId, appointmentType } });
export const bookAppointment = ({ centerId, appointmentType, petId, date, slotStart, documents, notes }) =>
  recordOf("bookAppointment", { body: cleanParams({ centerId, appointmentType, petId, date, slotStart, documents: documents?.length ? toDocumentRefs(documents) : undefined, notes: notes?.trim() || undefined }) });
export const rescheduleAppointment = (uid, date, slotStart) => recordOf("rescheduleAppointment", { body: { uid, date, slotStart } });
export const cancelAppointment = (uid, note) => recordOf("updateAppointmentStatus", { body: cleanParams({ uid, status: "CANCELED", note: note?.trim() || undefined }) });
export const listPetAppointments = (petId) => listOf("listAppointments", { query: { petId, pageNo: 0, pageSize: 20 } });

// ─── Registration certificates ────────────────────────────────────────────────────────────────────
export const getPetRegistration = async (uid) => (await callOwnerService("getPetRegistration", { query: { uid } })).record;
/** body from buildRegistrationBody + documents */
export const submitPetRegistration = (body) => recordOf("submitPetRegistration", { body: { ...body, documents: toDocumentRefs(body.documents) } });
export const resubmitPetRegistration = (uid, body) => recordOf("resubmitPetRegistration", { body: { ...body, uid, documents: toDocumentRefs(body.documents) } });

// ─── Insurance ────────────────────────────────────────────────────────────────────────────────────
/** → { record, checklist, readyToSubmit, consentVersion } (checklist fields only while the owner can edit it) */
export const getInsuranceApplication = async (uid) => {
  const payload = await callOwnerService("getInsuranceApplication", { query: { uid } });
  return { record: payload.record, checklist: payload.checklist || null, readyToSubmit: payload.readyToSubmit === true, consentVersion: payload.consentVersion || null };
};
export const createInsuranceDraft = async (petId, { documents, planPreferences } = {}) => {
  const payload = await callOwnerService("createInsuranceDraft", { body: cleanParams({ petId, documents: documents ? toDocumentRefs(documents) : undefined, planPreferences }) });
  return { record: payload.record, checklist: payload.checklist || [], readyToSubmit: payload.readyToSubmit === true };
};
export const updateInsuranceDraft = async (uid, { documents, planPreferences } = {}) => {
  const payload = await callOwnerService("updateInsuranceDraft", { body: cleanParams({ uid, documents: documents ? toDocumentRefs(documents) : undefined, planPreferences }) });
  return { record: payload.record, checklist: payload.checklist || [], readyToSubmit: payload.readyToSubmit === true };
};
export const submitInsuranceApplication = (uid, consentVersion) => recordOf("submitInsuranceApplication", { body: { uid, consent: { accepted: true, version: consentVersion } } });
export const withdrawInsuranceApplication = (uid, reason) => recordOf("withdrawInsuranceApplication", { body: cleanParams({ uid, reason: reason?.trim() || undefined }) });
export const acceptInsuranceQuote = (uid, quoteId) => recordOf("acceptInsuranceQuote", { body: { uid, quoteId } });
export const getInsurancePolicy = (uid) => recordOf("getInsurancePolicy", { query: { uid } });
