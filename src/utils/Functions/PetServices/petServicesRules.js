/**
 * Display rules for the pet-services dashboard. The backend (db-constants *_WORKFLOW) is the authority: these tables
 * only decide which buttons to SHOW; every move is re-checked server-side and a refusal's message is shown as is.
 * Keep them in step with milo-commons db-constants PET_REGISTRATION_WORKFLOW / INSURANCE_APPLICATION_WORKFLOW /
 * APPOINTMENT_BOOKING_WORKFLOW.
 */

// ─── Status labels + colours (one map for all three workflows) ────────────────────────────────────
export const STATUS_STYLES = {
  // registrations
  PENDING_VERIFICATION: { label: "Pending verification", color: "warning" },
  VERIFIED: { label: "Verified", color: "success" },
  REVOKED: { label: "Revoked", color: "dark" },
  // insurance applications
  DRAFT: { label: "Draft", color: "light" },
  SUBMITTED: { label: "Submitted", color: "warning" },
  UNDER_REVIEW: { label: "Under review", color: "info" },
  DOCUMENTS_REQUESTED: { label: "Documents requested", color: "warning" },
  QUOTE_SHARED: { label: "Quote shared", color: "primary" },
  PAYMENT_PENDING: { label: "Payment pending", color: "warning" },
  PAID: { label: "Paid", color: "success" },
  SENT_TO_INSURER: { label: "Sent to insurer", color: "info" },
  POLICY_ISSUED: { label: "Policy issued", color: "success" },
  WITHDRAWN: { label: "Withdrawn", color: "secondary" },
  // appointments (bookingStatus)
  CREATED: { label: "Requested", color: "warning" },
  CONFIRMED: { label: "Confirmed", color: "primary" },
  COMPLETED: { label: "Completed", color: "success" },
  NO_SHOW: { label: "No-show", color: "dark" },
  CANCELED: { label: "Cancelled", color: "secondary" },
  EXPIRED: { label: "Expired", color: "secondary" },
  // shared
  REJECTED: { label: "Rejected", color: "danger" },
  ACTIVE: { label: "Active", color: "success" },
  INACTIVE: { label: "Inactive", color: "secondary" },
  CANCELLED: { label: "Cancelled", color: "secondary" },
  // document review
  PENDING: { label: "Not reviewed", color: "light" },
  ACCEPTED: { label: "Accepted", color: "success" },
};

export const statusStyle = (status) => STATUS_STYLES[status] || { label: status ? String(status).replace(/_/g, " ").toLowerCase() : "—", color: "secondary" };

export const REGISTRATION_OPEN_STATUSES = ["PENDING_VERIFICATION"];
export const REGISTRATION_STATUSES = ["PENDING_VERIFICATION", "VERIFIED", "REJECTED", "REVOKED"];
export const APPLICATION_OPEN_STATUSES = ["SUBMITTED", "UNDER_REVIEW", "DOCUMENTS_REQUESTED", "QUOTE_SHARED", "PAYMENT_PENDING", "PAID", "SENT_TO_INSURER"];
export const APPLICATION_STATUSES = [...APPLICATION_OPEN_STATUSES, "POLICY_ISSUED", "REJECTED", "WITHDRAWN", "DRAFT"];
export const APPOINTMENT_STATUSES = ["CREATED", "CONFIRMED", "COMPLETED", "NO_SHOW", "REJECTED", "CANCELED", "EXPIRED"];
export const PAYMENT_MODES = ["UPI", "CARD", "CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"];
export const DEPARTMENTS = ["MUNICIPAL", "HEALTH", "VETERINARY", "OTHER"];
export const DOCUMENT_PROCESSES = [
  { code: "APPOINTMENT_BOOKING", label: "Appointment booking (default for every appointment type)" },
  { code: "REGISTRATION_CERTIFICATE", label: "Registration certificate" },
  { code: "INSURANCE_APPLICATION", label: "Insurance application" },
  { code: "POLICY_ISSUANCE", label: "Policy issuance (uploaded by agents)" },
];
export const DOCUMENT_SCOPES = ["OWNER", "PET"];
export const DOCUMENTS_MODES = ["BRING_TO_APPOINTMENT", "UPLOAD_BEFORE_BOOKING"];
export const COMPLETION_ACTIONS = ["NONE", "EXPECT_REGISTRATION_CERTIFICATE"];
export const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const COMMON_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];
export const HISTORY_INTERNAL = "INTERNAL";

// ─── Who may act ──────────────────────────────────────────────────────────────────────────────────
export const isAdminRole = (role) => role === "admin";
export const isStaffRole = (role) => role === "admin" || role === "agent";

/** Agent moves need the item claimed by the actor; admins may act on any item. */
export const canWorkItem = (record, me, role) => isAdminRole(role) || (!!record?.assignedTo && record.assignedTo === me);
/** Only open, unassigned items can be claimed (claiming your own again is a no-op, so it isn't offered). */
export const canClaim = (record, openStatuses) => openStatuses.includes(record?.status) && !record?.assignedTo;
export const canRelease = (record, me, role) => !!record?.assignedTo && (record.assignedTo === me || isAdminRole(role));

// ─── Registration review ──────────────────────────────────────────────────────────────────────────
/** Buttons for a certificate: verify / reject while pending (claimed), revoke when verified (admins only). */
export const registrationActions = (registration, me, role) => {
  if (!registration) return [];
  if (registration.status === "PENDING_VERIFICATION" && canWorkItem(registration, me, role)) return ["VERIFIED", "REJECTED"];
  if (registration.status === "VERIFIED" && isAdminRole(role)) return ["REVOKED"];
  return [];
};

// ─── Insurance application moves ──────────────────────────────────────────────────────────────────
// Agent moves per status (the owner's own moves — submit, accept quote, withdraw — are not shown here).
// QUOTE / PAYMENT / POLICY have dedicated forms; the rest go through updateInsuranceApplicationStatus.
const APPLICATION_AGENT_MOVES = {
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["DOCUMENTS_REQUESTED", "QUOTE", "REJECTED"],
  QUOTE_SHARED: ["QUOTE", "REJECTED"],
  PAYMENT_PENDING: ["PAYMENT", "QUOTE"],
  PAID: ["SENT_TO_INSURER", "REJECTED"],
  SENT_TO_INSURER: ["POLICY", "REJECTED"],
};
export const APPLICATION_MOVE_LABELS = {
  UNDER_REVIEW: "Start review",
  DOCUMENTS_REQUESTED: "Request documents",
  QUOTE: "Share quotes",
  REJECTED: "Reject",
  PAYMENT: "Record payment",
  SENT_TO_INSURER: "Mark sent to insurer",
  POLICY: "Issue policy",
};
/** Moves that need a reason the owner will see. */
export const MOVES_NEEDING_REASON = ["DOCUMENTS_REQUESTED", "REJECTED", "REVOKED"];

/** Agent moves on an application the actor holds (QUOTE on QUOTE_SHARED revises the shared quotes). */
export const applicationActions = (application, me, role) => {
  if (!application || !canWorkItem(application, me, role)) return [];
  return APPLICATION_AGENT_MOVES[application.status] || [];
};

export const acceptedQuote = (application) => (application?.quotes || []).find((q) => q.quoteId === application?.acceptedQuoteId) || null;

// ─── Appointments ─────────────────────────────────────────────────────────────────────────────────
/** Staff buttons for one appointment at time `now` (COMPLETED / NO_SHOW only after the slot started). */
export const appointmentActions = (appointment, now = Date.now()) => {
  if (!appointment) return [];
  const started = Number(appointment.appointmentAt) <= now;
  if (appointment.bookingStatus === "CREATED") return ["CONFIRMED", "REJECTED", "CANCELED", "RESCHEDULE"];
  if (appointment.bookingStatus === "CONFIRMED") return started ? ["COMPLETED", "NO_SHOW", "CANCELED"] : ["CANCELED", "RESCHEDULE"];
  return [];
};
export const APPOINTMENT_MOVE_LABELS = {
  CONFIRMED: "Confirm",
  REJECTED: "Reject",
  CANCELED: "Cancel",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  RESCHEDULE: "Reschedule",
};

// ─── Dates ────────────────────────────────────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, "0");
/** Local calendar date "YYYY-MM-DD". */
export const toLocalDate = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** "YYYY-MM-DD" (local) → epoch ms at local start (or end) of that day; null when invalid. */
export const localDayBoundary = (ymd, endOfDay = false) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return null;
  const d = endOfDay ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59, 999) : new Date(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
};
export const addDaysLocal = (ymd, days) => {
  const start = localDayBoundary(ymd);
  if (start === null) return null;
  const d = new Date(start);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
};
export const formatDateTime = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleString() : "—");
export const formatDay = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "—");
export const formatMoney = (money) => (money && typeof money.amount === "number" ? `${money.amount.toLocaleString()} ${money.currency || ""}`.trim() : "—");

/** Appointments → [{ day: "YYYY-MM-DD", items }] in time order. */
export const groupAppointmentsByDay = (appointments) => {
  const groups = new Map();
  [...(appointments || [])]
    .sort((a, b) => Number(a.appointmentAt) - Number(b.appointmentAt))
    .forEach((a) => {
      const day = toLocalDate(new Date(Number(a.appointmentAt)));
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(a);
    });
  return [...groups.entries()].map(([day, items]) => ({ day, items }));
};

// ─── Form → request builders (validation mirrors the backend so errors show before the call) ─────
const isYmd = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const positive = (value) => {
  const n = Number(value);
  return value !== "" && value !== null && Number.isFinite(n) && n > 0 ? n : null;
};

/** Quote rows (strings from inputs) → { quotes } | { error }. */
export const buildQuotes = (rows, today = toLocalDate()) => {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 5) return { error: "Share 1 to 5 quotes." };
  const quotes = [];
  for (const [i, row] of rows.entries()) {
    const n = i + 1;
    const insurerName = String(row.insurerName || "").trim();
    const planName = String(row.planName || "").trim();
    if (!insurerName || !planName) return { error: `Quote ${n}: insurer and plan are required.` };
    const amount = positive(row.premiumAmount);
    if (amount === null) return { error: `Quote ${n}: premium must be more than 0.` };
    const currency = String(row.currency || "INR").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return { error: `Quote ${n}: currency must be a 3-letter code (e.g. INR).` };
    const sumInsured = positive(row.sumInsured);
    if (sumInsured === null) return { error: `Quote ${n}: sum insured must be more than 0.` };
    if (!isYmd(row.validUntil) || row.validUntil < today) return { error: `Quote ${n}: valid until must be today or later.` };
    const quote = { insurerName, planName, premium: { amount, currency }, sumInsured, validUntil: row.validUntil };
    const coverageSummary = String(row.coverageSummary || "").trim();
    if (coverageSummary) quote.coverageSummary = coverageSummary.slice(0, 1000);
    quotes.push(quote);
  }
  return { quotes };
};

/** Offline payment form → body | { error }. Amount and currency always come from the accepted quote. */
export const buildPayment = (form, quote, now = Date.now()) => {
  if (!quote) return { error: "No accepted quote on this application." };
  if (!PAYMENT_MODES.includes(form.mode)) return { error: "Choose how the premium was paid." };
  const reference = String(form.reference || "").trim();
  if (!reference) return { error: "Enter the receipt or transaction reference." };
  const body = { mode: form.mode, reference: reference.slice(0, 100), amount: quote.premium.amount, currency: quote.premium.currency };
  if (form.receivedAt) {
    const receivedAt = new Date(form.receivedAt).getTime();
    if (!Number.isFinite(receivedAt) || receivedAt > now + 60000) return { error: "Received at must be in the past." };
    body.receivedAt = receivedAt;
  }
  const note = String(form.note || "").trim();
  if (note) body.note = note.slice(0, 500);
  return { body };
};

/** Policy form → { policy } | { error }; files checked against the POLICY_ISSUANCE requirements. */
export const buildPolicy = (form, requirements = [], filesByType = {}) => {
  const policyNumber = String(form.policyNumber || "").trim();
  if (!policyNumber) return { error: "Policy number is required." };
  if (!isYmd(form.startDate) || !isYmd(form.endDate) || form.endDate <= form.startDate) return { error: "Start and end dates are required (end after start)." };
  for (const r of requirements) {
    const files = filesByType[r.documentTypeCode] || [];
    if (r.required && files.length === 0) return { error: `Attach ${r.label || r.documentTypeCode}.` };
    if (r.maxFiles && files.length > r.maxFiles) return { error: `${r.label || r.documentTypeCode}: at most ${r.maxFiles} file(s).` };
    for (const f of files) {
      if (Array.isArray(r.allowedMimeTypes) && r.allowedMimeTypes.length && !r.allowedMimeTypes.includes(f.type)) {
        return { error: `${f.name}: allowed types are ${r.allowedMimeTypes.join(", ")}.` };
      }
      if (r.maxSizeMB && f.size > r.maxSizeMB * 1024 * 1024) return { error: `${f.name} is larger than ${r.maxSizeMB} MB.` };
    }
  }
  return { policy: { policyNumber: policyNumber.slice(0, 60), startDate: form.startDate, endDate: form.endDate } };
};

/** Per-document review choices { [storagePath]: { reviewStatus, rejectionReason } } → documentReviews | { error }. */
export const buildDocumentReviews = (choices = {}) => {
  const reviews = [];
  for (const [storagePath, choice] of Object.entries(choices)) {
    if (!choice || !choice.reviewStatus) continue;
    if (choice.reviewStatus === "REJECTED") {
      const rejectionReason = String(choice.rejectionReason || "").trim();
      if (!rejectionReason) return { error: "Give a reason for every rejected document." };
      reviews.push({ storagePath, reviewStatus: "REJECTED", rejectionReason: rejectionReason.slice(0, 300) });
    } else {
      reviews.push({ storagePath, reviewStatus: "ACCEPTED" });
    }
  }
  return { reviews };
};

// ─── Admin configuration builders ─────────────────────────────────────────────────────────────────
const intOrNull = (value) => (value === "" || value === null || value === undefined ? null : Number(value));

/** Requirement editor rows → [{ documentTypeCode, required, maxFiles? }] | { error }. */
export const buildRequirementList = (rows) => {
  const seen = new Set();
  const list = [];
  for (const row of rows || []) {
    if (!row.documentTypeCode) return { error: "Pick a document type on every row." };
    if (seen.has(row.documentTypeCode)) return { error: `${row.documentTypeCode} is listed twice.` };
    seen.add(row.documentTypeCode);
    const entry = { documentTypeCode: row.documentTypeCode, required: row.required === true };
    const maxFiles = intOrNull(row.maxFiles);
    if (maxFiles !== null) {
      if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > 20) return { error: `${row.documentTypeCode}: max files must be 1-20.` };
      entry.maxFiles = maxFiles;
    }
    list.push(entry);
  }
  return { value: list };
};

/** Document type form → body | { error } (create sends every field; code is fixed once created). */
export const buildDocumentType = (form) => {
  const code = String(form.code || "").trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(code)) return { error: "Code: UPPER_SNAKE_CASE, 2-64 characters (e.g. OWNER_AADHAAR)." };
  const label = String(form.label || "").trim();
  if (!label) return { error: "Label is required." };
  const allowedMimeTypes = [...new Set((form.allowedMimeTypes || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  if (allowedMimeTypes.length === 0) return { error: "Pick at least one allowed file type." };
  const maxSizeMB = Number(form.maxSizeMB);
  if (!(maxSizeMB > 0 && maxSizeMB <= 25)) return { error: "Max size must be more than 0 and at most 25 MB." };
  const maxFiles = Number(form.maxFiles || 1);
  if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > 20) return { error: "Max files must be 1-20." };
  const maxAgeDays = intOrNull(form.maxAgeDays);
  if (maxAgeDays !== null && !(Number.isInteger(maxAgeDays) && maxAgeDays >= 1 && maxAgeDays <= 3650)) return { error: "Max age must be 1-3650 days, or empty." };
  if (!DOCUMENT_SCOPES.includes(form.scope)) return { error: "Choose whom the document is about." };
  const sortOrder = Number(form.sortOrder || 0);
  if (!Number.isInteger(sortOrder)) return { error: "Sort order must be a whole number." };
  const description = String(form.description || "").trim();
  return {
    body: {
      code,
      label,
      description: description || null,
      scope: form.scope,
      allowedMimeTypes,
      maxSizeMB,
      maxFiles,
      maxAgeDays,
      sortOrder,
      status: form.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    },
  };
};

/** Appointment type form → body | { error }. */
export const buildAppointmentType = (form) => {
  const code = String(form.code || "").trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(code)) return { error: "Code: UPPER_SNAKE_CASE, 2-64 characters (e.g. MUNICIPAL_REGISTRATION)." };
  const label = String(form.label || "").trim();
  if (!label) return { error: "Label is required." };
  const allowedDepartments = (form.allowedDepartments || []).filter((d) => DEPARTMENTS.includes(d));
  if (allowedDepartments.length === 0) return { error: "Pick at least one department." };
  const policy = {};
  const ranges = [
    ["slotDurationMins", "Slot length", 5, 480, true],
    ["defaultCapacity", "Capacity per slot", 1, 500, true],
    ["bookingWindowDays", "Booking window", 1, 365, true],
    ["minLeadHours", "Minimum notice", 0, 720, false],
    ["cancelCutoffHours", "Cancellation cutoff", 0, 720, false],
  ];
  for (const [key, label2, min, max, required] of ranges) {
    const value = intOrNull(form.slotPolicy?.[key]);
    if (value === null) {
      if (required) return { error: `${label2} is required.` };
      policy[key] = 0;
      continue;
    }
    if (!Number.isInteger(value) || value < min || value > max) return { error: `${label2} must be a whole number between ${min} and ${max}.` };
    policy[key] = value;
  }
  let fee = null;
  if (form.feeEnabled) {
    const amount = Number(form.feeAmount);
    const currency = String(form.feeCurrency || "INR").trim().toUpperCase();
    if (!(form.feeAmount !== "" && amount >= 0) || !/^[A-Z]{3}$/.test(currency)) return { error: "Fee needs an amount (0 or more) and a 3-letter currency." };
    fee = { amount, currency };
    const note = String(form.feeNote || "").trim();
    if (note) fee.note = note.slice(0, 200);
  }
  const followUp = intOrNull(form.followUpAfterDays);
  if (followUp !== null && !(Number.isInteger(followUp) && followUp >= 1 && followUp <= 90)) return { error: "Follow-up must be 1-90 days, or empty." };
  const body = {
    code,
    label,
    description: String(form.description || "").trim() || null,
    allowedDepartments,
    documentsMode: DOCUMENTS_MODES.includes(form.documentsMode) ? form.documentsMode : "BRING_TO_APPOINTMENT",
    slotPolicy: policy,
    autoConfirm: form.autoConfirm === true,
    fee,
    completionAction: COMPLETION_ACTIONS.includes(form.completionAction) ? form.completionAction : "NONE",
    followUpAfterDays: followUp,
    status: form.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    sortOrder: Number.isInteger(Number(form.sortOrder || 0)) ? Number(form.sortOrder || 0) : 0,
  };
  if (form.overrideRequirements) {
    const requirements = buildRequirementList(form.requiredDocuments);
    if (requirements.error) return { error: requirements.error };
    body.requiredDocuments = requirements.value;
  } else {
    body.requiredDocuments = null;
  }
  return { body };
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Schedule editor { MON: [{start,end}] } → backend weeklySchedule | { error }. */
export const buildWeeklySchedule = (schedule) => {
  const value = {};
  for (const day of WEEKDAYS) {
    const windows = (schedule?.[day] || []).filter((w) => w.start || w.end);
    if (windows.length === 0) continue;
    if (windows.length > 6) return { error: `${day}: at most 6 opening windows.` };
    for (const w of windows) {
      if (!TIME.test(w.start) || !TIME.test(w.end) || w.start >= w.end) return { error: `${day}: every window needs a start before its end (HH:mm).` };
    }
    const sorted = [...windows].sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i++) if (sorted[i].start < sorted[i - 1].end) return { error: `${day}: opening windows overlap.` };
    value[day] = sorted.map((w) => ({ start: w.start, end: w.end }));
  }
  if (Object.keys(value).length === 0) return { error: "Add at least one opening window." };
  return { value };
};

/** Center form → body | { error }. `uid` present = update. */
export const buildCenter = (form) => {
  const name = String(form.name || "").trim();
  if (!name) return { error: "Name is required." };
  if (!DEPARTMENTS.includes(form.department)) return { error: "Choose a department." };
  const appointmentTypes = [...new Set(form.appointmentTypes || [])];
  if (appointmentTypes.length === 0) return { error: "Pick at least one appointment type the center offers." };
  const lat = Number(form.lat);
  const long = Number(form.long);
  if (form.lat === "" || form.long === "" || !(lat >= -90 && lat <= 90) || !(long >= -180 && long <= 180)) return { error: "Latitude (-90..90) and longitude (-180..180) are required." };
  const location = { lat, long };
  for (const key of ["address", "city", "state", "zip", "country"]) {
    const text = String(form[key] || "").trim();
    if (text) location[key] = text;
  }
  const timezone = String(form.timezone || "Asia/Kolkata").trim();
  const schedule = buildWeeklySchedule(form.weeklySchedule);
  if (schedule.error) return { error: schedule.error };
  const holidays = String(form.holidays || "")
    .split(/[\s,]+/)
    .map((d) => d.trim())
    .filter(Boolean);
  const badHoliday = holidays.find((d) => !isYmd(d));
  if (badHoliday) return { error: `Holiday ${badHoliday} must be YYYY-MM-DD.` };
  const contact = {};
  if (String(form.phone || "").trim()) contact.phone = String(form.phone).trim();
  if (String(form.email || "").trim()) contact.email = String(form.email).trim();
  const typeOverrides = {};
  for (const code of appointmentTypes) {
    const o = form.typeOverrides?.[code] || {};
    const entry = {};
    const capacity = intOrNull(o.capacity);
    if (capacity !== null) {
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) return { error: `${code}: capacity must be 1-500.` };
      entry.capacity = capacity;
    }
    const duration = intOrNull(o.slotDurationMins);
    if (duration !== null) {
      if (!Number.isInteger(duration) || duration < 5 || duration > 480) return { error: `${code}: slot length must be 5-480 minutes.` };
      entry.slotDurationMins = duration;
    }
    if (o.overrideRequirements) {
      const requirements = buildRequirementList(o.requiredDocuments);
      if (requirements.error) return { error: `${code}: ${requirements.error}` };
      entry.requiredDocuments = requirements.value;
    }
    if (Object.keys(entry).length) typeOverrides[code] = entry;
  }
  const organization = String(form.organization || "").trim();
  const body = {
    name,
    organization: organization || null,
    department: form.department,
    appointmentTypes,
    typeOverrides,
    location,
    timezone,
    weeklySchedule: schedule.value,
    holidays: [...new Set(holidays)].sort(),
    contact: Object.keys(contact).length ? contact : null,
    status: form.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  };
  if (form.uid) body.uid = form.uid;
  return { body };
};
