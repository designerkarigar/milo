import {
  buildPlanPreferences,
  buildRegistrationBody,
  canAcceptQuote,
  canChangeAppointment,
  canEditApplication,
  canWithdrawApplication,
  certificateMode,
  certificateSource,
  consentTextFor,
  documentStoragePath,
  formatFee,
  isClosedApplication,
  isQuoteValid,
  issuedAtFromDate,
  missingRequiredDocuments,
  nextActionInfo,
  primaryNextAction,
  registrationAppointmentTypes,
  registrationStage,
  insuranceStage,
  validateFileForRequirement,
} from "./ownerJourneyRules";

const TODAY = "2026-12-04";

describe("journey", () => {
  it("primary next action = first one with a step to open, else the first (an info step)", () => {
    expect(primaryNextAction({ nextActions: ["WAIT_FOR_VERIFICATION", "START_INSURANCE_APPLICATION"] })).toBe("START_INSURANCE_APPLICATION");
    expect(primaryNextAction({ nextActions: ["WAIT_FOR_REVIEW"] })).toBe("WAIT_FOR_REVIEW");
    expect(primaryNextAction({ nextActions: [] })).toBeNull();
    expect(primaryNextAction(null)).toBeNull();
  });

  it("unknown actions and stages still get a readable label", () => {
    expect(nextActionInfo("SOMETHING_NEW")).toEqual({ label: "something new", info: true });
    expect(registrationStage("NEW_STAGE")).toEqual({ label: "new stage", tone: "muted" });
    expect(insuranceStage("POLICY_ACTIVE")).toEqual({ label: "Insured", tone: "ok" });
  });

  it("certificate: resubmit when rejected; from the appointment when it was attended", () => {
    expect(certificateMode({ registration: { stage: "CERTIFICATE_REJECTED" } })).toBe("RESUBMIT");
    expect(certificateMode({ registration: { stage: "REGISTRATION_EXPIRED" } })).toBe("SUBMIT");
    expect(certificateSource({ registration: { stage: "AWAITING_CERTIFICATE", appointmentId: "b1" } })).toEqual({ source: "VIA_APPOINTMENT", appointmentId: "b1" });
    expect(certificateSource({ registration: { stage: "NOT_STARTED", appointmentId: null } })).toEqual({ source: "SELF_OBTAINED" });
    // A cancelled appointment leaves the stage NOT_STARTED: the member uploads a certificate they got themselves.
    expect(certificateSource({ registration: { stage: "NOT_STARTED", appointmentId: "b-cancelled" } })).toEqual({ source: "SELF_OBTAINED" });
  });
});

describe("insurance owner moves", () => {
  it("edit / withdraw / accept / closed by status", () => {
    expect(canEditApplication({ status: "DRAFT" })).toBe(true);
    expect(canEditApplication({ status: "DOCUMENTS_REQUESTED" })).toBe(true);
    expect(canEditApplication({ status: "SUBMITTED" })).toBe(false);
    expect(canWithdrawApplication({ status: "PAYMENT_PENDING" })).toBe(true);
    expect(canWithdrawApplication({ status: "PAID" })).toBe(false);
    expect(canAcceptQuote({ status: "QUOTE_SHARED" })).toBe(true);
    expect(canAcceptQuote({ status: "PAYMENT_PENDING" })).toBe(false);
    expect(isClosedApplication({ status: "WITHDRAWN" })).toBe(true);
    expect(isClosedApplication({ status: "DRAFT" })).toBe(false);
    expect(canEditApplication(null)).toBe(false);
  });

  it("a quote is valid until the end of its validUntil", () => {
    expect(isQuoteValid({ validUntil: 2000 }, 1000)).toBe(true);
    expect(isQuoteValid({ validUntil: 1000 }, 2000)).toBe(false);
  });

  it("consent text only for known versions", () => {
    expect(consentTextFor("2026-11-v1").length).toBeGreaterThan(0);
    expect(consentTextFor("2099-01-v9")).toBeNull();
  });

  it("plan preferences mirror the backend limits", () => {
    expect(buildPlanPreferences({})).toEqual({ value: null });
    expect(buildPlanPreferences({ coverageType: " Accident ", sumInsured: "50000", notes: " none " })).toEqual({ value: { coverageType: "Accident", sumInsured: 50000, notes: "none" } });
    expect(buildPlanPreferences({ sumInsured: "0" }).error).toMatch(/more than 0/);
    expect(buildPlanPreferences({ coverageType: "x".repeat(61) }).error).toMatch(/60/);
    expect(buildPlanPreferences({ notes: "x".repeat(1001) }).error).toMatch(/1000/);
  });
});

describe("registration certificate form", () => {
  const valid = { corporationName: " Noida Authority ", registrationNumber: " NOI/2026-001 ", issueDate: "2026-01-10" };

  it("builds the body the backend expects", () => {
    expect(buildRegistrationBody(valid, TODAY)).toEqual({ body: { corporationName: "Noida Authority", registrationNumber: "NOI/2026-001", issueDate: "2026-01-10" } });
    expect(buildRegistrationBody({ ...valid, expiryDate: "2027-01-10" }, TODAY).body.expiryDate).toBe("2027-01-10");
  });

  it("refuses what the backend refuses", () => {
    expect(buildRegistrationBody({ ...valid, corporationName: "" }, TODAY).error).toMatch(/corporation/);
    expect(buildRegistrationBody({ ...valid, registrationNumber: "ab" }, TODAY).error).toMatch(/3-40/);
    expect(buildRegistrationBody({ ...valid, registrationNumber: "#123" }, TODAY).error).toMatch(/3-40/);
    expect(buildRegistrationBody({ ...valid, issueDate: "2026-12-05" }, TODAY).error).toMatch(/Issue date/);
    expect(buildRegistrationBody({ ...valid, expiryDate: "2026-01-01" }, TODAY).error).toMatch(/after the issue date/);
    expect(buildRegistrationBody({ ...valid, expiryDate: "2026-12-01" }, TODAY).error).toMatch(/expired/);
  });
});

describe("documents", () => {
  const requirement = { documentTypeCode: "PET_PHOTO", label: "Pet photo", allowedMimeTypes: ["image/jpeg", "application/pdf"], maxSizeMB: 2 };

  it("checks type and size before uploading", () => {
    expect(validateFileForRequirement({ name: "a.jpg", type: "image/jpeg", size: 1000 }, requirement)).toBeNull();
    expect(validateFileForRequirement({ name: "a.gif", type: "image/gif", size: 1000 }, requirement)).toMatch(/JPG, PDF/);
    expect(validateFileForRequirement({ name: "big.pdf", type: "application/pdf", size: 3 * 1024 * 1024 }, requirement)).toMatch(/2 MB/);
    expect(validateFileForRequirement(null, requirement)).toBe("Choose a file.");
  });

  it("stores under pet-docs/<owner>/ with a generated name (never the user's file name)", () => {
    const p = documentStoragePath({ ownerId: "uid123", process: "INSURANCE_APPLICATION", petId: "pet/1", documentTypeCode: "OWNER_AADHAAR", fileName: "Ram Kumar aadhaar.PDF", contentType: "application/pdf", now: 42, random: () => 0.5 });
    expect(p).toBe("pet-docs/uid123/insurance_application/pet-1/owner_aadhaar-42-500000000.pdf");
    expect(documentStoragePath({ ownerId: "u", process: "p", petId: "x", documentTypeCode: "c", fileName: "scan.HEIC", contentType: "", now: 1, random: () => 0 })).toMatch(/\.heic$/);
  });

  it("lists required types that have no file yet", () => {
    const reqs = [
      { documentTypeCode: "A", required: true },
      { documentTypeCode: "B", required: true },
      { documentTypeCode: "C", required: false },
    ];
    expect(missingRequiredDocuments(reqs, [{ documentTypeCode: "A" }]).map((r) => r.documentTypeCode)).toEqual(["B"]);
    expect(missingRequiredDocuments(null, [])).toEqual([]);
  });

  it("issue date → epoch at local noon; blank/invalid → null", () => {
    expect(new Date(issuedAtFromDate("2026-11-30")).getDate()).toBe(30);
    expect(issuedAtFromDate("")).toBeNull();
    expect(issuedAtFromDate("30/11/2026")).toBeNull();
  });
});

describe("appointments", () => {
  const now = Date.UTC(2026, 11, 4, 10);
  const hour = 3600 * 1000;

  it("open appointments can change until the cutoff", () => {
    expect(canChangeAppointment({ bookingStatus: "CONFIRMED", appointmentAt: now + 30 * hour }, 24, now)).toBe(true);
    expect(canChangeAppointment({ bookingStatus: "CONFIRMED", appointmentAt: now + 10 * hour }, 24, now)).toBe(false);
    expect(canChangeAppointment({ bookingStatus: "CREATED", appointmentAt: now + hour }, 0, now)).toBe(true);
    expect(canChangeAppointment({ bookingStatus: "COMPLETED", appointmentAt: now + 30 * hour }, 0, now)).toBe(false);
  });

  it("registration types: active ones that end in a certificate, by sort order", () => {
    const types = [
      { code: "B", completionAction: "EXPECT_REGISTRATION_CERTIFICATE", sortOrder: 2 },
      { code: "VET", completionAction: "NONE" },
      { code: "A", completionAction: "EXPECT_REGISTRATION_CERTIFICATE", sortOrder: 1 },
      { code: "OLD", completionAction: "EXPECT_REGISTRATION_CERTIFICATE", status: "INACTIVE" },
    ];
    expect(registrationAppointmentTypes(types).map((t) => t.code)).toEqual(["A", "B"]);
  });

  it("fee display", () => {
    expect(formatFee(null)).toBe("Free");
    expect(formatFee({ amount: 0, currency: "INR" })).toBe("Free");
    expect(formatFee({ amount: 1500, currency: "INR" })).toBe(`${(1500).toLocaleString()} INR`);
  });
});
