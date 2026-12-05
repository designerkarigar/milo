/**
 * Display + form rules for the member "Registration & Insurance" pages. The backend is the authority: it computes the
 * journey (stages, nextActions) and re-checks every request. These rules decide what to SHOW and catch input mistakes
 * before a round trip. Mirrors milo-commons db-constants (INSURANCE_APPLICATION_WORKFLOW owner moves,
 * PRIVATE_DOCUMENT_CONFIG, INSURANCE_CONFIG) and pet-registrations-service checks — see petServicesContract.test.js.
 */

// ─── Journey ──────────────────────────────────────────────────────────────────────────────────────
/** Server nextActions → what the page offers. `panel` opens a section; `info` actions only explain the wait. */
export const NEXT_ACTIONS = {
  BOOK_REGISTRATION_APPOINTMENT: { label: "Book a registration appointment", panel: "book" },
  UPLOAD_CERTIFICATE: { label: "Upload the registration certificate", panel: "certificate" },
  WAIT_FOR_APPOINTMENT_CONFIRMATION: { label: "Waiting for the center to confirm your appointment", info: true },
  ATTEND_APPOINTMENT: { label: "Attend your appointment", info: true },
  WAIT_FOR_VERIFICATION: { label: "We're checking your certificate", info: true },
  FIX_CERTIFICATE: { label: "Fix and resubmit the certificate", panel: "certificate" },
  RENEW_REGISTRATION: { label: "Upload the renewed certificate", panel: "certificate" },
  START_INSURANCE_APPLICATION: { label: "Apply for pet insurance", panel: "insurance" },
  COMPLETE_APPLICATION: { label: "Finish your insurance application", panel: "insurance" },
  UPLOAD_REQUESTED_DOCUMENTS: { label: "Upload the documents your agent asked for", panel: "insurance" },
  WAIT_FOR_REVIEW: { label: "An agent is reviewing your application", info: true },
  REVIEW_QUOTE: { label: "Review your insurance quotes", panel: "insurance" },
  PAY_PREMIUM: { label: "Your agent will contact you to collect the premium", info: true },
  WAIT_FOR_POLICY: { label: "Your policy is being issued", info: true },
  VIEW_POLICY: { label: "View your policy", panel: "policy" },
};

export const nextActionInfo = (action) => NEXT_ACTIONS[action] || { label: String(action || "").replace(/_/g, " ").toLowerCase(), info: true };

export const REGISTRATION_STAGES = {
  NOT_STARTED: { label: "Not registered", tone: "muted" },
  APPOINTMENT_REQUESTED: { label: "Appointment requested", tone: "warn" },
  APPOINTMENT_CONFIRMED: { label: "Appointment confirmed", tone: "info" },
  AWAITING_CERTIFICATE: { label: "Waiting for your certificate", tone: "warn" },
  CERTIFICATE_UNDER_VERIFICATION: { label: "Certificate being verified", tone: "info" },
  CERTIFICATE_REJECTED: { label: "Certificate needs fixing", tone: "bad" },
  REGISTERED: { label: "Registered", tone: "ok" },
  REGISTRATION_EXPIRED: { label: "Registration expired", tone: "bad" },
};

export const INSURANCE_STAGES = {
  NOT_STARTED: { label: "Not insured", tone: "muted" },
  DRAFT: { label: "Application in progress", tone: "warn" },
  SUBMITTED: { label: "Application submitted", tone: "info" },
  UNDER_REVIEW: { label: "Under review", tone: "info" },
  DOCUMENTS_REQUESTED: { label: "Documents requested", tone: "warn" },
  QUOTE_SHARED: { label: "Quotes ready", tone: "warn" },
  PAYMENT_PENDING: { label: "Premium payment pending", tone: "warn" },
  PAID: { label: "Premium paid", tone: "info" },
  SENT_TO_INSURER: { label: "With the insurer", tone: "info" },
  POLICY_ISSUED: { label: "Insured", tone: "ok" },
  POLICY_ACTIVE: { label: "Insured", tone: "ok" },
  POLICY_EXPIRED: { label: "Policy expired", tone: "bad" },
  REJECTED: { label: "Application rejected", tone: "bad" },
  WITHDRAWN: { label: "Application withdrawn", tone: "muted" },
};

const stageOf = (table, stage) => table[stage] || { label: String(stage || "—").replace(/_/g, " ").toLowerCase(), tone: "muted" };
export const registrationStage = (stage) => stageOf(REGISTRATION_STAGES, stage);
export const insuranceStage = (stage) => stageOf(INSURANCE_STAGES, stage);

/** The journey's first actionable step (a panel), else the first info step. */
export const primaryNextAction = (journey) => {
  const actions = journey?.nextActions || [];
  return actions.find((a) => !nextActionInfo(a).info) || actions[0] || null;
};

/** Which certificate form to show: resubmit a rejected one, renew an expired one, or submit the first. */
export const certificateMode = (journey) => {
  const stage = journey?.registration?.stage;
  if (stage === "CERTIFICATE_REJECTED") return "RESUBMIT";
  return "SUBMIT";
};

/** VIA_APPOINTMENT when the certificate comes from the appointment the journey points at (attended), else SELF_OBTAINED. */
export const certificateSource = (journey) =>
  journey?.registration?.stage === "AWAITING_CERTIFICATE" && journey.registration.appointmentId
    ? { source: "VIA_APPOINTMENT", appointmentId: journey.registration.appointmentId }
    : { source: "SELF_OBTAINED" };

// ─── Insurance (owner moves of INSURANCE_APPLICATION_WORKFLOW) ────────────────────────────────────
export const EDITABLE_APPLICATION_STATUSES = ["DRAFT", "DOCUMENTS_REQUESTED"];
export const WITHDRAWABLE_STATUSES = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "DOCUMENTS_REQUESTED", "QUOTE_SHARED", "PAYMENT_PENDING"];
/** INSURANCE_TERMINAL_STATUSES: a new application may be started for the pet. */
export const CLOSED_APPLICATION_STATUSES = ["POLICY_ISSUED", "REJECTED", "WITHDRAWN"];
export const isClosedApplication = (application) => CLOSED_APPLICATION_STATUSES.includes(application?.status);
export const canEditApplication =(application) => EDITABLE_APPLICATION_STATUSES.includes(application?.status);
export const canWithdrawApplication = (application) => WITHDRAWABLE_STATUSES.includes(application?.status);
export const canAcceptQuote = (application) => application?.status === "QUOTE_SHARED";
export const isQuoteValid = (quote, now = Date.now()) => Number(quote?.validUntil) >= now;

/**
 * Consent the member accepts before submitting (documents are shared with insurers). Keyed by the backend's
 * INSURANCE_CONFIG.CONSENT_VERSION: when the backend moves to a version this map doesn't have, submit stays disabled
 * until the text for it is added here.
 */
export const CONSENT_TEXTS = {
  "2026-11-v1": [
    "I confirm that the details and documents I have provided are true and belong to me and my pet.",
    "I agree that Milo may share this application and its documents with insurance companies and their agents to get quotes and issue a policy for my pet.",
    "I understand that the premium is paid to the insurer through my Milo agent, that the policy terms are set by the insurer, and that I can withdraw this application until the premium is paid.",
  ],
};
export const consentTextFor = (version) => CONSENT_TEXTS[version] || null;

/** Plan preferences form → { value } | { error } (backend: coverageType ≤ 60 chars, sumInsured > 0, notes ≤ 1000). */
export const buildPlanPreferences = (form = {}) => {
  const value = {};
  const coverageType = String(form.coverageType || "").trim();
  if (coverageType) {
    if (coverageType.length > 60) return { error: "Coverage type: at most 60 characters." };
    value.coverageType = coverageType;
  }
  if (form.sumInsured !== undefined && form.sumInsured !== null && String(form.sumInsured).trim() !== "") {
    const sumInsured = Number(form.sumInsured);
    if (!Number.isFinite(sumInsured) || sumInsured <= 0) return { error: "Cover amount must be more than 0." };
    value.sumInsured = sumInsured;
  }
  const notes = String(form.notes || "").trim();
  if (notes) {
    if (notes.length > 1000) return { error: "Notes: at most 1000 characters." };
    value.notes = notes;
  }
  return { value: Object.keys(value).length ? value : null };
};

// ─── Registration certificate (pet-registrations-service _validateDetails) ────────────────────────
export const REGISTRATION_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/. -]{2,39}$/;
const isYmd = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const pad = (n) => String(n).padStart(2, "0");
export const todayYmd = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Certificate form → { body } | { error }. Documents are attached separately. */
export const buildRegistrationBody = (form, today = todayYmd()) => {
  const corporationName = String(form.corporationName || "").trim();
  if (!corporationName) return { error: "Enter the municipal corporation that issued the certificate." };
  if (corporationName.length > 150) return { error: "Corporation name: at most 150 characters." };
  const registrationNumber = String(form.registrationNumber || "").trim();
  if (!REGISTRATION_NUMBER_PATTERN.test(registrationNumber)) return { error: "Registration number: 3-40 letters, digits, spaces or / . -" };
  if (!isYmd(form.issueDate) || form.issueDate > today) return { error: "Issue date must be today or earlier." };
  const body = { corporationName, registrationNumber, issueDate: form.issueDate };
  if (form.expiryDate) {
    if (!isYmd(form.expiryDate) || form.expiryDate <= form.issueDate) return { error: "Expiry date must be after the issue date." };
    if (form.expiryDate < today) return { error: "This certificate has expired. Please renew it first." };
    body.expiryDate = form.expiryDate;
  }
  return { body };
};

// ─── Documents ────────────────────────────────────────────────────────────────────────────────────
export const DOCUMENT_ROOT_PREFIX = "pet-docs";
const MB = 1024 * 1024;

/** File vs requirement (type + size); null when fine. The backend re-checks the stored object. */
export const validateFileForRequirement = (file, requirement) => {
  if (!file) return "Choose a file.";
  const allowed = requirement?.allowedMimeTypes || [];
  if (allowed.length && !allowed.includes(file.type)) return `${file.name}: allowed file types are ${allowed.map(mimeLabel).join(", ")}.`;
  if (requirement?.maxSizeMB && file.size > requirement.maxSizeMB * MB) return `${file.name} is larger than ${requirement.maxSizeMB} MB.`;
  return null;
};

export const mimeLabel = (mime) => ({ "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WEBP", "image/heic": "HEIC" })[mime] || mime;

const EXTENSIONS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

/**
 * Object path in the private bucket: pet-docs/<owner>/<process>/<pet>/<type>-<time>-<random>.<ext>.
 * The owner folder is what the storage rules and the backend check; the rest only keeps files apart. The original
 * file name is not used in the path (it may hold personal data and odd characters).
 */
export const documentStoragePath = ({ ownerId, process, petId, documentTypeCode, fileName, contentType, now = Date.now(), random = Math.random }) => {
  const safe = (value) => String(value || "x").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 60);
  const fromName = /\.([a-z0-9]{2,5})$/i.exec(String(fileName || ""));
  const extension = EXTENSIONS[contentType] || (fromName ? fromName[1].toLowerCase() : "bin");
  return `${DOCUMENT_ROOT_PREFIX}/${ownerId}/${safe(process)}/${safe(petId)}/${safe(documentTypeCode)}-${now}-${Math.floor(random() * 1e9)}.${extension}`;
};

/** Required types with no file yet → requirement list. */
export const missingRequiredDocuments = (requirements, documents) =>
  (requirements || []).filter((r) => r.required && !(documents || []).some((d) => d.documentTypeCode === r.documentTypeCode));

/** Files of one type that still count (a REJECTED file must be replaced). */
export const documentsOfType = (documents, code) => (documents || []).filter((d) => d.documentTypeCode === code);

/** epoch ms from a local "YYYY-MM-DD" (noon, so time zones never shift the day); null when blank/invalid. */
export const issuedAtFromDate = (ymd) => {
  if (!isYmd(ymd)) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  const value = new Date(y, m - 1, d, 12).getTime();
  return Number.isFinite(value) ? value : null;
};

// ─── Appointments ─────────────────────────────────────────────────────────────────────────────────
export const OPEN_APPOINTMENT_STATUSES = ["CREATED", "CONFIRMED"];
/** Owners may cancel / reschedule an open appointment until `cancelCutoffHours` before it (backend re-checks). */
export const canChangeAppointment = (appointment, cancelCutoffHours = 0, now = Date.now()) =>
  OPEN_APPOINTMENT_STATUSES.includes(appointment?.bookingStatus) && Number(appointment?.appointmentAt) - now > Number(cancelCutoffHours || 0) * 3600 * 1000;

/** Appointment types a member books for registration (those that end in a certificate), sorted. */
export const registrationAppointmentTypes = (types) =>
  [...(types || [])].filter((t) => t.status !== "INACTIVE" && t.completionAction === "EXPECT_REGISTRATION_CERTIFICATE").sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));

export const formatFee = (fee) => (fee && typeof fee.amount === "number" ? (fee.amount === 0 ? "Free" : `${fee.amount.toLocaleString()} ${fee.currency || ""}`.trim()) : "Free");
