/**
 * CONTRACT TEST — the dashboard against the backend's own constants (milo-base/milo-commons/commons/db-constants.js).
 * The web keeps small copies of backend enums and workflows (to label statuses and decide which buttons to show).
 * When the backend changes one of them, this test fails and names what drifted.
 *
 * milo-base is expected next to milo-web (the workspace layout); override with MILO_BASE_DIR. When it is absent (e.g. a
 * CI checkout of milo-web alone) the suite is skipped with a notice instead of failing.
 */
import fs from "fs";
import path from "path";
import { PET_SERVICES_ACTION_METHODS, ENTITY_TYPES } from "./petServicesApi";
import { OWNER_ACTION_METHODS } from "./ownerPetServicesApi";
import {
  CLOSED_APPLICATION_STATUSES,
  CONSENT_TEXTS,
  DOCUMENT_ROOT_PREFIX,
  EDITABLE_APPLICATION_STATUSES,
  NEXT_ACTIONS,
  REGISTRATION_NUMBER_PATTERN,
  REGISTRATION_STAGES,
  WITHDRAWABLE_STATUSES,
} from "./ownerJourneyRules";
import {
  APPLICATION_OPEN_STATUSES,
  APPLICATION_STATUSES,
  APPOINTMENT_STATUSES,
  COMPLETION_ACTIONS,
  DEPARTMENTS,
  DOCUMENTS_MODES,
  DOCUMENT_PROCESSES,
  DOCUMENT_SCOPES,
  PAYMENT_MODES,
  REGISTRATION_OPEN_STATUSES,
  REGISTRATION_STATUSES,
  STATUS_STYLES,
  WEEKDAYS,
  applicationActions,
  appointmentActions,
  registrationActions,
} from "./petServicesRules";

jest.mock("../Api/apiClient", () => ({ apiClient: {}, responseBody: () => null, apiErrorMessage: () => "", isMissingGatewayRoute: () => false }));
jest.mock("../../../firebase", () => ({ auth: {}, privateDocsStorage: {} }));
jest.mock("firebase/storage", () => ({ ref: jest.fn(), uploadBytes: jest.fn() }));

const baseDir = process.env.MILO_BASE_DIR || path.resolve(__dirname, "../../../../../milo-base");
const constantsFile = path.join(baseDir, "milo-commons/commons/db-constants.js");
const available = fs.existsSync(constantsFile);
// eslint-disable-next-line import/no-dynamic-require, global-require
const backend = available ? require(constantsFile) : {};

const sorted = (list) => [...list].sort();
const values = (enumObject) => sorted(Object.values(enumObject));
const AGENT = "AGENT";
const ADMIN = "ADMIN";

if (!available) {
  // eslint-disable-next-line no-console
  console.warn(`pet-services contract test skipped: ${constantsFile} not found (set MILO_BASE_DIR).`);
}
const describeIfBackend = available ? describe : describe.skip;

describeIfBackend("contract: actions", () => {
  it("every action the dashboard calls exists on /petServices with the same HTTP method", () => {
    for (const [action, method] of Object.entries(PET_SERVICES_ACTION_METHODS)) {
      expect({ action, exists: Boolean(backend.PET_SERVICES_ACTIONS[action]) }).toEqual({ action, exists: true });
      expect({ action, method: backend.PET_SERVICES_ACTIONS[action].method }).toEqual({ action, method: method.toUpperCase() });
    }
  });

  it("the dashboard calls no owner-only flows (it is a staff tool) and nothing above ADMIN", () => {
    const ownerOnly = ["bookAppointment", "submitPetRegistration", "resubmitPetRegistration", "createInsuranceDraft", "updateInsuranceDraft", "submitInsuranceApplication", "withdrawInsuranceApplication", "acceptInsuranceQuote", "checkDocuments", "getPetInsuranceJourney"];
    ownerOnly.forEach((action) => expect(PET_SERVICES_ACTION_METHODS).not.toHaveProperty(action));
    Object.keys(PET_SERVICES_ACTION_METHODS).forEach((action) => expect(Object.keys(backend.PET_SERVICES_ROLE_RANK)).toContain(backend.PET_SERVICES_ACTIONS[action].minRole));
  });

  it("every action the member pages call exists with the same method and is open to pet owners (USER or PUBLIC)", () => {
    for (const [action, method] of Object.entries(OWNER_ACTION_METHODS)) {
      const backendAction = backend.PET_SERVICES_ACTIONS[action];
      expect({ action, exists: Boolean(backendAction) }).toEqual({ action, exists: true });
      expect({ action, method: backendAction.method }).toEqual({ action, method: method.toUpperCase() });
      expect({ action, minRole: ["PUBLIC", "USER"].includes(backendAction.minRole) }).toEqual({ action, minRole: true });
    }
  });

  it("member pages call no staff action", () => {
    const ownerUsable = Object.entries(backend.PET_SERVICES_ACTIONS)
      .filter(([, a]) => ["PUBLIC", "USER"].includes(a.minRole))
      .map(([name]) => name);
    Object.keys(OWNER_ACTION_METHODS).forEach((action) => expect(ownerUsable).toContain(action));
  });

  it("entity types used for queues and document links are backend record types", () => {
    Object.values(ENTITY_TYPES).forEach((t) => expect(Object.keys(backend.PET_SERVICES_RECORD_TYPES)).toContain(t));
  });
});

describeIfBackend("contract: enums", () => {
  it("statuses", () => {
    expect(sorted(REGISTRATION_STATUSES)).toEqual(values(backend.PET_REGISTRATION_STATUS));
    expect(sorted(APPLICATION_STATUSES)).toEqual(values(backend.INSURANCE_APPLICATION_STATUS));
    APPOINTMENT_STATUSES.forEach((s) => expect(Object.values(backend.BOOKING_STATUS)).toContain(s));
  });

  it("queue open statuses match the claimable statuses", () => {
    expect(sorted(REGISTRATION_OPEN_STATUSES)).toEqual(sorted(backend.PET_SERVICES_RECORD_TYPES.PET_REGISTRATION.queue.openStatuses));
    expect(sorted(APPLICATION_OPEN_STATUSES)).toEqual(sorted(backend.PET_SERVICES_RECORD_TYPES.INSURANCE_APPLICATION.queue.openStatuses));
  });

  it("form choices", () => {
    expect(sorted(PAYMENT_MODES)).toEqual(sorted(backend.INSURANCE_PAYMENT_MODES));
    expect(sorted(DEPARTMENTS)).toEqual(values(backend.APPOINTMENT_DEPARTMENTS));
    expect(sorted(DOCUMENT_PROCESSES.map((p) => p.code))).toEqual(values(backend.DOCUMENT_PROCESSES));
    expect(sorted(DOCUMENT_SCOPES)).toEqual(values(backend.DOCUMENT_SCOPE));
    expect(sorted(DOCUMENTS_MODES)).toEqual(values(backend.APPOINTMENT_DOCUMENTS_MODE));
    expect(sorted(COMPLETION_ACTIONS)).toEqual(values(backend.APPOINTMENT_COMPLETION_ACTIONS));
    expect(sorted(WEEKDAYS)).toEqual(sorted(backend.APPOINTMENT_WEEKDAYS));
  });

  it("every status the backend can return has a label and colour", () => {
    const all = [
      ...Object.values(backend.PET_REGISTRATION_STATUS),
      ...Object.values(backend.INSURANCE_APPLICATION_STATUS),
      ...Object.values(backend.BOOKING_STATUS),
      ...Object.values(backend.DOCUMENT_REVIEW_STATUS),
      ...Object.values(backend.INSURANCE_POLICY_STATUS),
      ...Object.values(backend.APPOINTMENT_CONFIG_STATUS),
      ...Object.values(backend.DOCUMENT_TYPE_STATUS),
    ];
    // Generic booking statuses (APPROVED, IN_PROGRESS) never occur on staff-managed appointments.
    const notOnAppointments = ["APPROVED", "IN_PROGRESS"];
    all.filter((s) => !notOnAppointments.includes(s)).forEach((s) => expect({ status: s, styled: Boolean(STATUS_STYLES[s]) }).toEqual({ status: s, styled: true }));
  });

  it("form limits mirrored in the builders still match", () => {
    expect(backend.PRIVATE_DOCUMENT_CONFIG.MAX_SIZE_MB_LIMIT).toBe(25); // buildDocumentType: max 25 MB
    expect(backend.PRIVATE_DOCUMENT_CONFIG.MAX_FILES_LIMIT).toBe(20); // buildDocumentType / buildRequirementList: 1-20
    expect(backend.INSURANCE_CONFIG.MAX_QUOTES).toBe(5); // buildQuotes: 1-5
    expect(backend.APPOINTMENT_CONFIG.MAX_CAPACITY_PER_SLOT).toBe(500); // buildAppointmentType / buildCenter
    expect([backend.APPOINTMENT_CONFIG.MIN_SLOT_DURATION_MINS, backend.APPOINTMENT_CONFIG.MAX_SLOT_DURATION_MINS]).toEqual([5, 480]);
    expect(backend.APPOINTMENT_CONFIG.MAX_BOOKING_WINDOW_DAYS).toBe(365);
    expect(backend.APPOINTMENT_CONFIG.MAX_WINDOWS_PER_DAY).toBe(6); // buildWeeklySchedule
    expect(backend.APPOINTMENT_CONFIG.MAX_LIST_PAGE_SIZE).toBeGreaterThanOrEqual(100); // listAppointments pageSize 100
    expect(backend.APPOINTMENT_CONFIG.MAX_SEARCH_RESULTS).toBeGreaterThanOrEqual(50); // searchAppointmentCenters limit 50
  });
});

// Service files are read as TEXT, never required (requiring milo-api modules connects to the live database).
const serviceSource = (file) => (available ? fs.readFileSync(path.join(baseDir, "milo-api/services", file), "utf8") : "");

describeIfBackend("contract: member journey pages", () => {
  const ownerTargets = (status) =>
    Object.entries(backend.INSURANCE_APPLICATION_WORKFLOW[status] || {})
      .filter(([, rule]) => rule.allowOwner)
      .map(([to]) => to);

  it("owner insurance moves: edit/submit, withdraw, and what counts as closed", () => {
    const statuses = Object.values(backend.INSURANCE_APPLICATION_STATUS);
    expect(sorted(EDITABLE_APPLICATION_STATUSES)).toEqual(sorted(statuses.filter((s) => ownerTargets(s).includes("SUBMITTED"))));
    expect(sorted(WITHDRAWABLE_STATUSES)).toEqual(sorted(statuses.filter((s) => ownerTargets(s).includes("WITHDRAWN"))));
    expect(sorted(CLOSED_APPLICATION_STATUSES)).toEqual(sorted(backend.INSURANCE_TERMINAL_STATUSES));
  });

  it("the consent text exists for the version the backend requires", () => {
    expect(CONSENT_TEXTS[backend.INSURANCE_CONFIG.CONSENT_VERSION]).toBeTruthy();
  });

  it("documents go under the folder the backend accepts", () => {
    expect(DOCUMENT_ROOT_PREFIX).toBe(backend.PRIVATE_DOCUMENT_CONFIG.ROOT_PREFIX);
  });

  it("registration number check matches the backend's", () => {
    const match = /const REGISTRATION_NUMBER_PATTERN = (\/.+\/);/.exec(serviceSource("pet-registrations-service.js"));
    expect(match && match[1]).toBe(String(REGISTRATION_NUMBER_PATTERN));
  });

  it("every journey stage and next action the backend computes has a label", () => {
    const source = serviceSource("pet-journey-service.js");
    const stageBlock = /const REGISTRATION_STAGES = \{([\s\S]*?)\};/.exec(source)[1];
    const stages = [...stageBlock.matchAll(/([A-Z_]+):/g)].map((m) => m[1]);
    expect(stages.length).toBeGreaterThan(5);
    stages.forEach((s) => expect({ stage: s, labelled: Boolean(REGISTRATION_STAGES[s]) }).toEqual({ stage: s, labelled: true }));
    const actions = [...source.matchAll(/actions: \[([^\]]*)\]/g)]
      .flatMap((m) => [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]))
      .concat([...(/const INSURANCE_STAGE_ACTIONS = \{([\s\S]*?)\};/.exec(source)[1].matchAll(/'([A-Z_]+)'/g))].map((m) => m[1]));
    expect(actions.length).toBeGreaterThan(10);
    [...new Set(actions)].forEach((a) => expect({ action: a, handled: Boolean(NEXT_ACTIONS[a]) }).toEqual({ action: a, handled: true }));
  });
});

/** Backend transitions from `status` an agent (or admin) may make on a claimed item. */
const staffTargets = (workflow, status, role) =>
  Object.entries(workflow[status] || {})
    .filter(([, rule]) => backend.PET_SERVICES_ROLE_RANK[role] >= backend.PET_SERVICES_ROLE_RANK[rule.minRole] && !(rule.allowOwner && rule.minRole === ADMIN && role !== ADMIN))
    .map(([to]) => to);

describeIfBackend("contract: workflows (buttons shown = moves the backend allows)", () => {
  const me = "agent-1";

  it("registration: agent on a claimed certificate, admin revoke", () => {
    const wf = backend.PET_REGISTRATION_WORKFLOW;
    for (const status of Object.keys(backend.PET_REGISTRATION_STATUS)) {
      const ui = registrationActions({ status, assignedTo: me }, me, "agent");
      expect({ status, ui: sorted(ui) }).toEqual({ status, ui: sorted(staffTargets(wf, status, AGENT)) });
    }
    // Admin: the agent moves plus revoke (admin-only); the owner's resubmit is never a staff button.
    expect(sorted(registrationActions({ status: "PENDING_VERIFICATION" }, "boss", "admin"))).toEqual(sorted(staffTargets(wf, "PENDING_VERIFICATION", ADMIN)));
    expect(registrationActions({ status: "VERIFIED" }, "boss", "admin")).toEqual(staffTargets(wf, "VERIFIED", ADMIN));
    expect(wf.REJECTED.PENDING_VERIFICATION.allowOwner).toBe(true);
  });

  it("insurance: every agent move is offered, and every offered move is allowed", () => {
    const wf = backend.INSURANCE_APPLICATION_WORKFLOW;
    const target = { QUOTE: "QUOTE_SHARED", PAYMENT: "PAID", POLICY: "POLICY_ISSUED" };
    for (const status of Object.values(backend.INSURANCE_APPLICATION_STATUS)) {
      const ui = applicationActions({ status, assignedTo: me }, me, "agent");
      const uiTargets = ui
        .filter((move) => !(move === "QUOTE" && status === "QUOTE_SHARED")) // revising shared quotes keeps the status
        .map((move) => target[move] || move);
      // Owner moves (allowOwner + minRole ADMIN) are the owner's: submit, accept a quote, withdraw.
      const agentTargets = Object.entries(wf[status] || {})
        .filter(([, rule]) => rule.minRole === AGENT)
        .map(([to]) => to);
      expect({ status, ui: sorted(uiTargets) }).toEqual({ status, ui: sorted(agentTargets) });
      Object.entries(wf[status] || {})
        .filter(([, rule]) => rule.minRole === AGENT)
        .forEach(([, rule]) => expect(rule.requiresAssignee).toBe(true)); // why the UI needs the claim
    }
  });

  it("insurance: moves that need a reason in the backend need one in the dialog", () => {
    const { MOVES_NEEDING_REASON } = jest.requireActual("./petServicesRules");
    const needingReason = [backend.INSURANCE_APPLICATION_WORKFLOW, backend.PET_REGISTRATION_WORKFLOW].flatMap((wf) =>
      Object.values(wf).flatMap((transitions) =>
        Object.entries(transitions)
          .filter(([, rule]) => rule.requiresReason)
          .map(([to]) => to)
      )
    );
    expect(needingReason.length).toBeGreaterThan(0);
    expect([...new Set(needingReason)].filter((to) => !MOVES_NEEDING_REASON.includes(to))).toEqual([]);
  });

  it("appointments: staff moves per status, and only COMPLETED / NO_SHOW wait for the slot", () => {
    const wf = backend.APPOINTMENT_BOOKING_WORKFLOW;
    const future = { appointmentAt: Date.now() + 3_600_000 };
    const past = { appointmentAt: Date.now() - 3_600_000 };
    for (const status of Object.keys(wf)) {
      const allowed = staffTargets(wf, status, AGENT);
      const shown = new Set([...appointmentActions({ bookingStatus: status, ...future }), ...appointmentActions({ bookingStatus: status, ...past })].filter((a) => a !== "RESCHEDULE"));
      expect({ status, shown: sorted([...shown]) }).toEqual({ status, shown: sorted(allowed) });
      allowed.forEach((to) => {
        const before = appointmentActions({ bookingStatus: status, ...future }).includes(to);
        expect({ status, to, beforeSlot: before }).toEqual({ status, to, beforeSlot: !wf[status][to].afterAppointment });
      });
    }
    Object.keys(backend.BOOKING_STATUS)
      .filter((s) => !wf[s])
      .forEach((s) => expect(appointmentActions({ bookingStatus: s, ...past })).toEqual([]));
  });
});
