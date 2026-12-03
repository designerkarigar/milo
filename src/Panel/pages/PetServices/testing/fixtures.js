// Test data shaped like milo-base /petServices replies (see milo-api services/*-service.js). Used only by tests.
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const SESSIONS = {
  agent: { userName: "agent-1", role: "agent", isAdmin: false, isStaff: true },
  otherAgent: { userName: "agent-2", role: "agent", isAdmin: false, isStaff: true },
  admin: { userName: "admin-1", role: "admin", isAdmin: true, isStaff: true },
};

export const DOCUMENT_TYPES = [
  { code: "OWNER_AADHAAR", label: "Aadhaar (masked)", scope: "OWNER", allowedMimeTypes: ["application/pdf", "image/jpeg"], maxSizeMB: 5, maxFiles: 2, status: "ACTIVE", sortOrder: 1 },
  { code: "PET_HEALTH_CERTIFICATE", label: "Health certificate", scope: "PET", allowedMimeTypes: ["application/pdf"], maxSizeMB: 5, maxFiles: 1, maxAgeDays: 30, status: "ACTIVE", sortOrder: 2 },
  { code: "MUNICIPAL_REGISTRATION_CERTIFICATE", label: "Registration certificate", scope: "PET", allowedMimeTypes: ["application/pdf"], maxSizeMB: 5, maxFiles: 1, status: "ACTIVE", sortOrder: 3 },
  { code: "POLICY_DOCUMENT", label: "Policy document", scope: "PET", allowedMimeTypes: ["application/pdf"], maxSizeMB: 10, maxFiles: 1, status: "ACTIVE", sortOrder: 4 },
  { code: "OLD_FORM", label: "Old form", scope: "OWNER", allowedMimeTypes: ["application/pdf"], maxSizeMB: 2, maxFiles: 1, status: "INACTIVE", sortOrder: 9 },
];

export const POLICY_REQUIREMENT = { documentTypeCode: "POLICY_DOCUMENT", label: "Policy document", required: true, maxFiles: 1, allowedMimeTypes: ["application/pdf"], maxSizeMB: 10 };

export const doc = (code, path, extra = {}) => ({ documentTypeCode: code, storagePath: path, contentType: "application/pdf", sizeBytes: 2048, ...extra });

export const history = (...entries) => entries.map((e, i) => ({ at: 1_700_000_000_000 + i * 1000, by: "someone", role: "OWNER", visibility: "USER", ...e }));

export const registration = (extra = {}) => ({
  uid: "reg-1",
  petId: "pet-1",
  petName: "Bruno",
  userName: "owner-1",
  source: "SELF_OBTAINED",
  corporationName: "Noida Authority",
  registrationNumber: "NDA-123",
  issueDate: "2026-11-20",
  status: "PENDING_VERIFICATION",
  isActiveRegistration: true,
  flags: [],
  documents: [doc("MUNICIPAL_REGISTRATION_CERTIFICATE", "pet-docs/u1/cert.pdf")],
  statusHistory: history({ from: null, to: "PENDING_VERIFICATION", event: "SUBMITTED" }),
  lastActivityAt: 1_700_000_000_000,
  createdAt: 1_700_000_000_000,
  ...extra,
});

export const QUOTES = [
  { quoteId: "q-1", insurerName: "Acme", planName: "Basic", premium: { amount: 2499, currency: "INR" }, sumInsured: 50000, validUntil: Date.now() + 10 * DAY },
  { quoteId: "q-2", insurerName: "Zen", planName: "Plus", premium: { amount: 3999, currency: "INR" }, sumInsured: 100000, validUntil: Date.now() + 10 * DAY, coverageSummary: "Accidents and illness" },
];

export const application = (status = "SUBMITTED", extra = {}) => ({
  uid: "app-1",
  petId: "pet-1",
  petName: "Bruno",
  userName: "owner-1",
  registrationId: "reg-1",
  status,
  documents: [doc("OWNER_AADHAAR", "pet-docs/u1/aadhaar.pdf"), doc("PET_HEALTH_CERTIFICATE", "pet-docs/u1/health.pdf", { issuedAt: 1_700_000_000_000 })],
  planPreferences: { coverageType: "Accident", sumInsured: 50000 },
  consent: { accepted: true, version: "2026-11-v1", acceptedAt: 1_700_000_000_000 },
  submittedAt: 1_700_000_000_000,
  statusHistory: history({ from: "DRAFT", to: "SUBMITTED", event: "SUBMITTED" }, { from: status, to: status, event: "NOTE", note: "call the owner", visibility: "INTERNAL", role: "AGENT" }),
  lastActivityAt: 1_700_000_000_000,
  ...(["QUOTE_SHARED", "PAYMENT_PENDING", "PAID", "SENT_TO_INSURER", "POLICY_ISSUED"].includes(status) ? { quotes: QUOTES } : {}),
  ...(["PAYMENT_PENDING", "PAID", "SENT_TO_INSURER", "POLICY_ISSUED"].includes(status) ? { acceptedQuoteId: "q-1" } : {}),
  ...(["PAID", "SENT_TO_INSURER", "POLICY_ISSUED"].includes(status)
    ? { payment: { mode: "UPI", reference: "UPI-1", amount: 2499, currency: "INR", receivedAt: 1_700_000_000_000, recordedBy: "agent-1" } }
    : {}),
  ...(status === "POLICY_ISSUED" ? { policyId: "pol-1", insurerReference: "INS-9" } : {}),
  ...extra,
});

export const policy = (extra = {}) => ({
  uid: "pol-1",
  applicationId: "app-1",
  petId: "pet-1",
  policyNumber: "POL-777",
  insurerName: "Acme",
  planName: "Basic",
  startDate: "2026-12-01",
  endDate: "2027-11-30",
  sumInsured: 50000,
  premium: { amount: 2499, currency: "INR" },
  status: "ACTIVE",
  issuedBy: "agent-1",
  issuedAt: 1_700_000_000_000,
  documents: [doc("POLICY_DOCUMENT", "pet-docs-staff/policies/app-1/policy.pdf", { reviewStatus: "ACCEPTED" })],
  ...extra,
});

export const appointment = (extra = {}) => ({
  uid: "bk-1",
  serviceType: "appointment_centers",
  serviceUID: "center-1",
  userName: "owner-1",
  petId: "pet-1",
  petName: "Bruno",
  appointmentType: "MUNICIPAL_REGISTRATION",
  appointmentTypeLabel: "Municipal registration",
  bookingStatus: "CREATED",
  appointmentAt: Date.now() + 2 * DAY,
  completionAction: "EXPECT_REGISTRATION_CERTIFICATE",
  documents: [doc("OWNER_AADHAAR", "pet-docs/u1/aadhaar.pdf")],
  statusHistory: history({ from: null, to: "CREATED", event: "BOOKED" }),
  ...extra,
});

export const center = (extra = {}) => ({
  uid: "center-1",
  name: "Noida Center",
  department: "MUNICIPAL",
  appointmentTypes: ["MUNICIPAL_REGISTRATION"],
  typeOverrides: { MUNICIPAL_REGISTRATION: { capacity: 10 } },
  location: { lat: 28.62, long: 77.36, city: "Noida", address: "Sector 62" },
  timezone: "Asia/Kolkata",
  weeklySchedule: { MON: [{ start: "10:00", end: "13:00" }] },
  holidays: ["2026-12-25"],
  status: "ACTIVE",
  ...extra,
});

export const appointmentType = (extra = {}) => ({
  code: "MUNICIPAL_REGISTRATION",
  label: "Municipal registration",
  allowedDepartments: ["MUNICIPAL"],
  documentsMode: "BRING_TO_APPOINTMENT",
  slotPolicy: { slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30, minLeadHours: 2, cancelCutoffHours: 12 },
  autoConfirm: false,
  fee: { amount: 150, currency: "INR" },
  completionAction: "EXPECT_REGISTRATION_CERTIFICATE",
  status: "ACTIVE",
  sortOrder: 0,
  ...extra,
});

export const availability = () => ({
  centerId: "center-1",
  appointmentType: "MUNICIPAL_REGISTRATION",
  timezone: "Asia/Kolkata",
  days: [
    { date: "2999-01-04", slots: [{ slotStart: "10:00", remaining: 2 }, { slotStart: "10:30", remaining: 0 }] },
    { date: "2999-01-05", slots: [] },
  ],
});

export const HOUR_MS = HOUR;
export const DAY_MS = DAY;
