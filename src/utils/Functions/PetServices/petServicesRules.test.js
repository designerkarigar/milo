import {
  STATUS_STYLES,
  acceptedQuote,
  addDaysLocal,
  canWorkItem,
  formatDateTime,
  formatDay,
  formatMoney,
  isAdminRole,
  isStaffRole,
  toLocalDate,
  appointmentActions,
  applicationActions,
  buildAppointmentType,
  buildCenter,
  buildDocumentReviews,
  buildDocumentType,
  buildPayment,
  buildPolicy,
  buildQuotes,
  buildRequirementList,
  buildWeeklySchedule,
  canClaim,
  canRelease,
  groupAppointmentsByDay,
  localDayBoundary,
  registrationActions,
  statusStyle,
} from "./petServicesRules";

const ME = "agent-1";

describe("who may act", () => {
  it("claim only open, unassigned items; release your own (admins any assigned)", () => {
    expect(canClaim({ status: "PENDING_VERIFICATION" }, ["PENDING_VERIFICATION"])).toBe(true);
    expect(canClaim({ status: "PENDING_VERIFICATION", assignedTo: "x" }, ["PENDING_VERIFICATION"])).toBe(false);
    expect(canClaim({ status: "VERIFIED" }, ["PENDING_VERIFICATION"])).toBe(false);
    expect(canRelease({ assignedTo: ME }, ME, "agent")).toBe(true);
    expect(canRelease({ assignedTo: "other" }, ME, "agent")).toBe(false);
    expect(canRelease({ assignedTo: "other" }, "boss", "admin")).toBe(true);
    expect(canRelease({}, "boss", "admin")).toBe(false);
  });

  it("registration buttons need the claim; revoke is admin-only", () => {
    expect(registrationActions({ status: "PENDING_VERIFICATION", assignedTo: ME }, ME, "agent")).toEqual(["VERIFIED", "REJECTED"]);
    expect(registrationActions({ status: "PENDING_VERIFICATION" }, ME, "agent")).toEqual([]);
    expect(registrationActions({ status: "PENDING_VERIFICATION" }, "boss", "admin")).toEqual(["VERIFIED", "REJECTED"]);
    expect(registrationActions({ status: "VERIFIED", assignedTo: ME }, ME, "agent")).toEqual([]);
    expect(registrationActions({ status: "VERIFIED" }, "boss", "admin")).toEqual(["REVOKED"]);
  });

  it("application moves follow the workflow for the holder", () => {
    const held = (status) => applicationActions({ status, assignedTo: ME }, ME, "agent");
    expect(held("SUBMITTED")).toEqual(["UNDER_REVIEW"]);
    expect(held("UNDER_REVIEW")).toEqual(["DOCUMENTS_REQUESTED", "QUOTE", "REJECTED"]);
    expect(held("PAYMENT_PENDING")).toEqual(["PAYMENT", "QUOTE"]);
    expect(held("SENT_TO_INSURER")).toEqual(["POLICY", "REJECTED"]);
    expect(held("DOCUMENTS_REQUESTED")).toEqual([]); // waiting for the owner
    expect(held("POLICY_ISSUED")).toEqual([]);
    expect(applicationActions({ status: "SUBMITTED", assignedTo: "other" }, ME, "agent")).toEqual([]);
    expect(applicationActions({ status: "PAID" }, "boss", "admin")).toEqual(["SENT_TO_INSURER", "REJECTED"]);
  });

  it("appointments: completed / no-show only after the slot started", () => {
    const at = 1_000_000;
    expect(appointmentActions({ bookingStatus: "CREATED", appointmentAt: at }, at - 1)).toEqual(["CONFIRMED", "REJECTED", "CANCELED", "RESCHEDULE"]);
    expect(appointmentActions({ bookingStatus: "CONFIRMED", appointmentAt: at }, at - 1)).toEqual(["CANCELED", "RESCHEDULE"]);
    expect(appointmentActions({ bookingStatus: "CONFIRMED", appointmentAt: at }, at)).toEqual(["COMPLETED", "NO_SHOW", "CANCELED"]);
    expect(appointmentActions({ bookingStatus: "COMPLETED", appointmentAt: at }, at)).toEqual([]);
  });

  it("unknown statuses still get a readable badge", () => {
    expect(statusStyle("SOME_NEW_STATE").label).toBe("some new state");
    expect(statusStyle("PAID").color).toBe("success");
  });
});

describe("agent forms", () => {
  const row = { insurerName: "Acme", planName: "Gold", premiumAmount: "4500", currency: "inr", sumInsured: "100000", validUntil: "2026-12-31", coverageSummary: " Accidents " };

  it("buildQuotes converts numbers and validates every quote", () => {
    expect(buildQuotes([row], "2026-12-02")).toEqual({
      quotes: [{ insurerName: "Acme", planName: "Gold", premium: { amount: 4500, currency: "INR" }, sumInsured: 100000, validUntil: "2026-12-31", coverageSummary: "Accidents" }],
    });
    expect(buildQuotes([{ ...row, validUntil: "2026-12-01" }], "2026-12-02").error).toMatch(/today or later/);
    expect(buildQuotes([{ ...row, premiumAmount: "0" }], "2026-12-02").error).toMatch(/premium/);
    expect(buildQuotes([], "2026-12-02").error).toMatch(/1 to 5/);
    expect(buildQuotes(Array(6).fill(row), "2026-12-02").error).toMatch(/1 to 5/);
  });

  it("buildPayment always takes the amount from the accepted quote", () => {
    const quote = { premium: { amount: 4500, currency: "INR" } };
    expect(buildPayment({ mode: "UPI", reference: " TXN1 ", amount: 1 }, quote)).toEqual({ body: { mode: "UPI", reference: "TXN1", amount: 4500, currency: "INR" } });
    expect(buildPayment({ mode: "BITCOIN", reference: "x" }, quote).error).toBeTruthy();
    expect(buildPayment({ mode: "UPI", reference: "" }, quote).error).toMatch(/reference/);
    expect(buildPayment({ mode: "UPI", reference: "x" }, null).error).toMatch(/accepted quote/);
    expect(buildPayment({ mode: "UPI", reference: "x", receivedAt: "2999-01-01T10:00" }, quote, Date.now()).error).toMatch(/past/);
  });

  it("buildPolicy checks dates and the configured documents", () => {
    const reqs = [{ documentTypeCode: "POLICY_DOCUMENT", label: "Policy", required: true, maxFiles: 1, allowedMimeTypes: ["application/pdf"], maxSizeMB: 1 }];
    const pdf = { name: "p.pdf", type: "application/pdf", size: 100 };
    const form = { policyNumber: "P-1", startDate: "2026-12-02", endDate: "2027-12-01" };
    expect(buildPolicy(form, reqs, { POLICY_DOCUMENT: [pdf] })).toEqual({ policy: form });
    expect(buildPolicy(form, reqs, {}).error).toMatch(/Attach Policy/);
    expect(buildPolicy(form, reqs, { POLICY_DOCUMENT: [{ ...pdf, type: "image/png" }] }).error).toMatch(/allowed types/);
    expect(buildPolicy(form, reqs, { POLICY_DOCUMENT: [{ ...pdf, size: 2 * 1024 * 1024 }] }).error).toMatch(/larger than 1 MB/);
    expect(buildPolicy({ ...form, endDate: "2026-12-01" }, reqs, { POLICY_DOCUMENT: [pdf] }).error).toMatch(/end after start/);
  });

  it("buildDocumentReviews needs a reason for every rejection and skips undecided rows", () => {
    expect(buildDocumentReviews({ a: { reviewStatus: "ACCEPTED" }, b: { reviewStatus: "REJECTED", rejectionReason: " blurry " }, c: { reviewStatus: "" } })).toEqual({
      reviews: [
        { storagePath: "a", reviewStatus: "ACCEPTED" },
        { storagePath: "b", reviewStatus: "REJECTED", rejectionReason: "blurry" },
      ],
    });
    expect(buildDocumentReviews({ b: { reviewStatus: "REJECTED" } }).error).toMatch(/reason/);
  });
});

describe("admin configuration builders", () => {
  it("buildRequirementList: no duplicates, optional maxFiles", () => {
    expect(buildRequirementList([{ documentTypeCode: "A", required: true, maxFiles: "" }, { documentTypeCode: "B", required: false, maxFiles: "2" }])).toEqual({
      value: [{ documentTypeCode: "A", required: true }, { documentTypeCode: "B", required: false, maxFiles: 2 }],
    });
    expect(buildRequirementList([{ documentTypeCode: "A" }, { documentTypeCode: "A" }]).error).toMatch(/twice/);
    expect(buildRequirementList([{ documentTypeCode: "" }]).error).toMatch(/Pick/);
  });

  it("buildDocumentType normalises the form", () => {
    const built = buildDocumentType({ code: "owner_pan", label: " PAN ", scope: "OWNER", allowedMimeTypes: ["Application/PDF", "application/pdf"], maxSizeMB: "2", maxFiles: "1", maxAgeDays: "", sortOrder: "3" });
    expect(built.body).toEqual({ code: "OWNER_PAN", label: "PAN", description: null, scope: "OWNER", allowedMimeTypes: ["application/pdf"], maxSizeMB: 2, maxFiles: 1, maxAgeDays: null, sortOrder: 3, status: "ACTIVE" });
    expect(buildDocumentType({ code: "X", label: "x" }).error).toMatch(/Code/);
    expect(buildDocumentType({ code: "AB", label: "x", scope: "PET", allowedMimeTypes: ["application/pdf"], maxSizeMB: "30", maxFiles: 1 }).error).toMatch(/25 MB/);
  });

  it("buildAppointmentType builds the slot policy, fee and document override", () => {
    const form = {
      code: "municipal_registration",
      label: "Registration",
      allowedDepartments: ["MUNICIPAL"],
      documentsMode: "BRING_TO_APPOINTMENT",
      slotPolicy: { slotDurationMins: "30", defaultCapacity: "5", bookingWindowDays: "30", minLeadHours: "", cancelCutoffHours: "12" },
      autoConfirm: false,
      feeEnabled: true,
      feeAmount: "150",
      feeCurrency: "inr",
      feeNote: "",
      completionAction: "EXPECT_REGISTRATION_CERTIFICATE",
      followUpAfterDays: "",
      overrideRequirements: false,
      status: "ACTIVE",
      sortOrder: 0,
    };
    const { body } = buildAppointmentType(form);
    expect(body.code).toBe("MUNICIPAL_REGISTRATION");
    expect(body.slotPolicy).toEqual({ slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30, minLeadHours: 0, cancelCutoffHours: 12 });
    expect(body.fee).toEqual({ amount: 150, currency: "INR" });
    expect(body.requiredDocuments).toBeNull();
    expect(body.followUpAfterDays).toBeNull();
    expect(buildAppointmentType({ ...form, slotPolicy: { ...form.slotPolicy, slotDurationMins: "2" } }).error).toMatch(/Slot length/);
    expect(buildAppointmentType({ ...form, allowedDepartments: [] }).error).toMatch(/department/);
    expect(buildAppointmentType({ ...form, overrideRequirements: true, requiredDocuments: [{ documentTypeCode: "A", required: true }] }).body.requiredDocuments).toEqual([{ documentTypeCode: "A", required: true }]);
  });

  it("buildWeeklySchedule sorts windows and refuses overlaps", () => {
    expect(buildWeeklySchedule({ MON: [{ start: "14:00", end: "17:00" }, { start: "10:00", end: "13:00" }], TUE: [] })).toEqual({
      value: { MON: [{ start: "10:00", end: "13:00" }, { start: "14:00", end: "17:00" }] },
    });
    expect(buildWeeklySchedule({ MON: [{ start: "10:00", end: "13:00" }, { start: "12:00", end: "14:00" }] }).error).toMatch(/overlap/);
    expect(buildWeeklySchedule({ MON: [{ start: "13:00", end: "10:00" }] }).error).toMatch(/start before/);
    expect(buildWeeklySchedule({}).error).toMatch(/at least one/);
  });

  it("buildCenter builds location, overrides and holidays", () => {
    const form = {
      uid: "c1",
      name: "Noida Center",
      organization: "",
      department: "MUNICIPAL",
      appointmentTypes: ["MUNICIPAL_REGISTRATION"],
      typeOverrides: { MUNICIPAL_REGISTRATION: { capacity: "10", slotDurationMins: "" }, OTHER: { capacity: "3" } },
      address: "Sector 62",
      city: "Noida",
      lat: "28.62",
      long: "77.36",
      timezone: "Asia/Kolkata",
      weeklySchedule: { MON: [{ start: "10:00", end: "13:00" }] },
      holidays: "2026-12-25, 2026-12-25 2027-01-26",
      phone: "",
      email: "",
      status: "ACTIVE",
    };
    const { body } = buildCenter(form);
    expect(body.uid).toBe("c1");
    expect(body.location).toEqual({ lat: 28.62, long: 77.36, address: "Sector 62", city: "Noida" });
    expect(body.typeOverrides).toEqual({ MUNICIPAL_REGISTRATION: { capacity: 10 } }); // overrides of types not offered are dropped
    expect(body.holidays).toEqual(["2026-12-25", "2027-01-26"]);
    expect(body.organization).toBeNull();
    expect(body.contact).toBeNull();
    expect(buildCenter({ ...form, lat: "" }).error).toMatch(/Latitude/);
    expect(buildCenter({ ...form, holidays: "25-12-2026" }).error).toMatch(/YYYY-MM-DD/);
  });
});

describe("dates", () => {
  it("local day boundaries and grouping", () => {
    const start = localDayBoundary("2026-12-02");
    const end = localDayBoundary("2026-12-02", true);
    expect(end - start).toBe(24 * 60 * 60 * 1000 - 1);
    expect(localDayBoundary("02/12/2026")).toBeNull();
    const day1 = new Date(2026, 11, 2, 10, 0).getTime();
    const day2 = new Date(2026, 11, 3, 9, 0).getTime();
    const groups = groupAppointmentsByDay([{ uid: "b", appointmentAt: day2 }, { uid: "a2", appointmentAt: day1 + 60000 }, { uid: "a1", appointmentAt: day1 }]);
    expect(groups.map((g) => [g.day, g.items.map((i) => i.uid)])).toEqual([
      ["2026-12-02", ["a1", "a2"]],
      ["2026-12-03", ["b"]],
    ]);
  });

  it("toLocalDate / addDaysLocal across month and year ends; formatting never throws", () => {
    expect(toLocalDate(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(addDaysLocal("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysLocal("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysLocal("bad", 1)).toBeNull();
    expect(groupAppointmentsByDay([])).toEqual([]);
    expect(groupAppointmentsByDay(undefined)).toEqual([]);
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDay(0)).toBe("—");
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney({ amount: 1500, currency: "INR" })).toMatch(/1,?500 INR/);
    expect(formatMoney({ amount: "x" })).toBe("—");
  });
});

describe("rules: every branch", () => {
  it("canWorkItem: holder or admin only", () => {
    expect(canWorkItem({ assignedTo: ME }, ME, "agent")).toBe(true);
    expect(canWorkItem({ assignedTo: "x" }, ME, "agent")).toBe(false);
    expect(canWorkItem({}, ME, "agent")).toBe(false);
    expect(canWorkItem({}, "boss", "admin")).toBe(true);
    expect(canWorkItem(null, ME, "agent")).toBe(false);
  });

  it("role helpers", () => {
    expect([isAdminRole("admin"), isAdminRole("agent"), isStaffRole("agent"), isStaffRole("admin"), isStaffRole("user"), isStaffRole(undefined)]).toEqual([true, false, true, true, false, false]);
  });

  it("actions for missing records are empty", () => {
    expect(registrationActions(null, ME, "admin")).toEqual([]);
    expect(applicationActions(undefined, ME, "admin")).toEqual([]);
    expect(appointmentActions(null)).toEqual([]);
    expect(registrationActions({ status: "REJECTED" }, "boss", "admin")).toEqual([]); // the owner resubmits
  });

  it("every application status: holder moves", () => {
    const held = (status) => applicationActions({ status, assignedTo: ME }, ME, "agent");
    expect(held("DRAFT")).toEqual([]);
    expect(held("QUOTE_SHARED")).toEqual(["QUOTE", "REJECTED"]);
    expect(held("PAID")).toEqual(["SENT_TO_INSURER", "REJECTED"]);
    expect(held("REJECTED")).toEqual([]);
    expect(held("WITHDRAWN")).toEqual([]);
  });

  it("acceptedQuote", () => {
    expect(acceptedQuote({ quotes: [{ quoteId: "a" }, { quoteId: "b" }], acceptedQuoteId: "b" })).toEqual({ quoteId: "b" });
    expect(acceptedQuote({ quotes: [{ quoteId: "a" }] })).toBeNull();
    expect(acceptedQuote(null)).toBeNull();
  });

  it("every status has a style; unknown and empty get a neutral one", () => {
    Object.entries(STATUS_STYLES).forEach(([key, s]) => {
      expect(s.label).toBeTruthy();
      expect(["primary", "secondary", "success", "danger", "warning", "info", "light", "dark"]).toContain(s.color);
      expect(statusStyle(key)).toBe(s);
    });
    expect(statusStyle(undefined)).toEqual({ label: "—", color: "secondary" });
  });

  it("buildQuotes: each field's error", () => {
    const row = { insurerName: "A", planName: "B", premiumAmount: "1", currency: "INR", sumInsured: "2", validUntil: "2999-01-01" };
    const TODAY = "2026-12-02";
    expect(buildQuotes([{ ...row, currency: "RUPEE" }], TODAY).error).toMatch(/currency/);
    expect(buildQuotes([{ ...row, sumInsured: "" }], TODAY).error).toMatch(/sum insured/);
    expect(buildQuotes([{ ...row, premiumAmount: "abc" }], TODAY).error).toMatch(/premium/);
    expect(buildQuotes([{ ...row, validUntil: "01/01/2999" }], TODAY).error).toMatch(/valid until/);
    expect(buildQuotes([row, { ...row, planName: " " }], TODAY).error).toMatch(/^Quote 2/);
    expect(buildQuotes(null, TODAY).error).toBeTruthy();
    expect(buildQuotes([{ ...row, currency: "" }], TODAY).quotes[0].premium.currency).toBe("INR"); // default
    expect(buildQuotes([{ ...row, validUntil: TODAY }], TODAY).quotes).toHaveLength(1); // today is fine
    expect(buildQuotes([{ ...row, coverageSummary: "x".repeat(1500) }], TODAY).quotes[0].coverageSummary).toHaveLength(1000);
    expect(buildQuotes(Array(5).fill(row), TODAY).quotes).toHaveLength(5);
  });

  it("buildPayment: receivedAt, note and reference limits", () => {
    const quote = { premium: { amount: 10, currency: "INR" } };
    const now = new Date(2026, 11, 2, 12, 0).getTime();
    expect(buildPayment({ mode: "CASH", reference: "r", receivedAt: "2026-12-01T10:00", note: "  paid at desk " }, quote, now).body).toEqual({
      mode: "CASH",
      reference: "r",
      amount: 10,
      currency: "INR",
      receivedAt: new Date(2026, 11, 1, 10, 0).getTime(),
      note: "paid at desk",
    });
    expect(buildPayment({ mode: "CASH", reference: "x".repeat(150) }, quote, now).body.reference).toHaveLength(100);
    expect(buildPayment({ mode: "CASH", reference: "r", receivedAt: "not a date" }, quote, now).error).toMatch(/past/);
  });

  it("buildPolicy: optional, multi-file and unconfigured documents", () => {
    const form = { policyNumber: " P-1 ", startDate: "2026-12-02", endDate: "2027-12-01" };
    expect(buildPolicy(form, [], {}).policy.policyNumber).toBe("P-1");
    expect(buildPolicy(form).policy).toBeTruthy();
    const optional = [{ documentTypeCode: "SCHEDULE", required: false, maxFiles: 2, allowedMimeTypes: [] }];
    expect(buildPolicy(form, optional, {}).policy).toBeTruthy();
    const f = { name: "a.pdf", type: "application/pdf", size: 1 };
    expect(buildPolicy(form, optional, { SCHEDULE: [f, f, f] }).error).toMatch(/at most 2/);
    expect(buildPolicy({ ...form, policyNumber: "" }, [], {}).error).toMatch(/Policy number/);
    expect(buildPolicy({ ...form, startDate: "" }, [], {}).error).toMatch(/dates/);
  });

  it("buildDocumentReviews: empty input and reason length", () => {
    expect(buildDocumentReviews()).toEqual({ reviews: [] });
    expect(buildDocumentReviews({ p: null })).toEqual({ reviews: [] });
    expect(buildDocumentReviews({ p: { reviewStatus: "REJECTED", rejectionReason: "x".repeat(400) } }).reviews[0].rejectionReason).toHaveLength(300);
  });

  it("buildRequirementList: empty list and maxFiles bounds", () => {
    expect(buildRequirementList([])).toEqual({ value: [] });
    expect(buildRequirementList(undefined)).toEqual({ value: [] });
    expect(buildRequirementList([{ documentTypeCode: "A", maxFiles: "0" }]).error).toMatch(/1-20/);
    expect(buildRequirementList([{ documentTypeCode: "A", maxFiles: "21" }]).error).toMatch(/1-20/);
    expect(buildRequirementList([{ documentTypeCode: "A", maxFiles: "1.5" }]).error).toMatch(/1-20/);
    expect(buildRequirementList([{ documentTypeCode: "A", required: "yes" }]).value[0].required).toBe(false); // only true counts
  });

  it("buildDocumentType: every field's error and normalisation", () => {
    const base = { code: "PET_X", label: "X", scope: "PET", allowedMimeTypes: ["application/pdf"], maxSizeMB: 5, maxFiles: 1 };
    expect(buildDocumentType({ ...base, label: " " }).error).toMatch(/Label/);
    expect(buildDocumentType({ ...base, allowedMimeTypes: [] }).error).toMatch(/file type/);
    expect(buildDocumentType({ ...base, maxSizeMB: 0 }).error).toMatch(/25 MB/);
    expect(buildDocumentType({ ...base, maxFiles: 21 }).error).toMatch(/1-20/);
    expect(buildDocumentType({ ...base, maxAgeDays: "0" }).error).toMatch(/3650/);
    expect(buildDocumentType({ ...base, maxAgeDays: "4000" }).error).toMatch(/3650/);
    expect(buildDocumentType({ ...base, scope: "VET" }).error).toMatch(/whom/);
    expect(buildDocumentType({ ...base, sortOrder: "1.5" }).error).toMatch(/Sort order/);
    expect(buildDocumentType({ ...base, code: "1ABC" }).error).toMatch(/Code/);
    const built = buildDocumentType({ ...base, maxAgeDays: "30", status: "INACTIVE", description: " shown " }).body;
    expect(built).toMatchObject({ maxAgeDays: 30, status: "INACTIVE", description: "shown", maxFiles: 1, sortOrder: 0 });
    expect(buildDocumentType({ ...base, maxFiles: undefined }).body.maxFiles).toBe(1);
  });

  it("buildAppointmentType: fee, follow-up, modes and override errors", () => {
    const base = {
      code: "T_1",
      label: "T",
      allowedDepartments: ["HEALTH", "NOPE"],
      slotPolicy: { slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30 },
      documentsMode: "WHATEVER",
      completionAction: "WHATEVER",
    };
    const { body } = buildAppointmentType(base);
    expect(body).toMatchObject({ allowedDepartments: ["HEALTH"], documentsMode: "BRING_TO_APPOINTMENT", completionAction: "NONE", fee: null, autoConfirm: false, status: "ACTIVE", description: null });
    expect(body.slotPolicy).toEqual({ slotDurationMins: 30, defaultCapacity: 5, bookingWindowDays: 30, minLeadHours: 0, cancelCutoffHours: 0 });
    expect(buildAppointmentType({ ...base, feeEnabled: true, feeAmount: "", feeCurrency: "INR" }).error).toMatch(/Fee/);
    expect(buildAppointmentType({ ...base, feeEnabled: true, feeAmount: "-1" }).error).toMatch(/Fee/);
    expect(buildAppointmentType({ ...base, feeEnabled: true, feeAmount: "0", feeCurrency: "inr", feeNote: " at desk " }).body.fee).toEqual({ amount: 0, currency: "INR", note: "at desk" });
    expect(buildAppointmentType({ ...base, followUpAfterDays: "91" }).error).toMatch(/Follow-up/);
    expect(buildAppointmentType({ ...base, followUpAfterDays: "7" }).body.followUpAfterDays).toBe(7);
    expect(buildAppointmentType({ ...base, slotPolicy: { ...base.slotPolicy, defaultCapacity: "" } }).error).toMatch(/Capacity per slot is required/);
    expect(buildAppointmentType({ ...base, slotPolicy: { ...base.slotPolicy, bookingWindowDays: "366" } }).error).toMatch(/Booking window/);
    expect(buildAppointmentType({ ...base, slotPolicy: { ...base.slotPolicy, cancelCutoffHours: "721" } }).error).toMatch(/Cancellation cutoff/);
    expect(buildAppointmentType({ ...base, overrideRequirements: true, requiredDocuments: [{ documentTypeCode: "" }] }).error).toMatch(/Pick/);
    expect(buildAppointmentType({ ...base, label: "" }).error).toMatch(/Label/);
    expect(buildAppointmentType({ ...base, code: "x" }).error).toMatch(/Code/);
  });

  it("buildWeeklySchedule: format, empty windows and limits", () => {
    expect(buildWeeklySchedule({ MON: [{ start: "9:00", end: "10:00" }] }).error).toMatch(/HH:mm/);
    expect(buildWeeklySchedule({ MON: [{ start: "", end: "" }], TUE: [{ start: "10:00", end: "11:00" }] }).value).toEqual({ TUE: [{ start: "10:00", end: "11:00" }] });
    const seven = Array.from({ length: 7 }, (_, i) => ({ start: `${String(8 + i).padStart(2, "0")}:00`, end: `${String(8 + i).padStart(2, "0")}:30` }));
    expect(buildWeeklySchedule({ SAT: seven }).error).toMatch(/at most 6/);
    expect(buildWeeklySchedule({ MON: [{ start: "10:00", end: "10:00" }] }).error).toMatch(/start before/);
    expect(buildWeeklySchedule({ FUN: [{ start: "10:00", end: "11:00" }] }).error).toMatch(/at least one/); // unknown days ignored
    expect(buildWeeklySchedule(undefined).error).toMatch(/at least one/);
  });

  it("buildCenter: required fields, contact, overrides and status", () => {
    const base = {
      name: "C",
      department: "MUNICIPAL",
      appointmentTypes: ["T"],
      lat: "1",
      long: "2",
      weeklySchedule: { MON: [{ start: "10:00", end: "11:00" }] },
    };
    const { body } = buildCenter(base);
    expect(body).toEqual({
      name: "C",
      organization: null,
      department: "MUNICIPAL",
      appointmentTypes: ["T"],
      typeOverrides: {},
      location: { lat: 1, long: 2 },
      timezone: "Asia/Kolkata",
      weeklySchedule: { MON: [{ start: "10:00", end: "11:00" }] },
      holidays: [],
      contact: null,
      status: "ACTIVE",
    });
    expect(body.uid).toBeUndefined(); // create
    expect(buildCenter({ ...base, name: "" }).error).toMatch(/Name/);
    expect(buildCenter({ ...base, department: "POLICE" }).error).toMatch(/department/);
    expect(buildCenter({ ...base, appointmentTypes: [] }).error).toMatch(/appointment type/);
    expect(buildCenter({ ...base, lat: "91" }).error).toMatch(/Latitude/);
    expect(buildCenter({ ...base, long: "-181" }).error).toMatch(/Latitude/);
    expect(buildCenter({ ...base, weeklySchedule: {} }).error).toMatch(/opening window/);
    expect(buildCenter({ ...base, typeOverrides: { T: { capacity: "501" } } }).error).toMatch(/capacity/);
    expect(buildCenter({ ...base, typeOverrides: { T: { slotDurationMins: "4" } } }).error).toMatch(/slot length/);
    expect(buildCenter({ ...base, typeOverrides: { T: { overrideRequirements: true, requiredDocuments: [{ documentTypeCode: "A" }, { documentTypeCode: "A" }] } } }).error).toMatch(/^T: /);
    const full = buildCenter({ ...base, phone: " 0120-555 ", email: "a@b.co", status: "INACTIVE", organization: " Org ", appointmentTypes: ["T", "T"], typeOverrides: { T: { overrideRequirements: true, requiredDocuments: [{ documentTypeCode: "A", required: true }] } } }).body;
    expect(full).toMatchObject({ contact: { phone: "0120-555", email: "a@b.co" }, status: "INACTIVE", organization: "Org", appointmentTypes: ["T"], typeOverrides: { T: { requiredDocuments: [{ documentTypeCode: "A", required: true }] } } });
  });
});
