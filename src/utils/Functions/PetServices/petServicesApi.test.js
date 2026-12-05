import {
  PetServiceError,
  callPetService,
  cleanParams,
  requirementsKey,
  claimWorkItem,
  getCurrentPetRegistration,
  getPetRegistration,
  isVersionConflict,
  issueInsurancePolicy,
  listAllAppointmentCenters,
  listAppointments,
  listInsuranceApplications,
  listPetRegistrations,
  queueQuery,
  recordInsurancePayment,
  reviewPetRegistration,
  saveDocumentRequirementsSetting,
  updateAppointmentStatus,
  uploadPolicyDocument,
} from "./petServicesApi";
import { apiClient } from "../Api/apiClient";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), post: jest.fn() },
  responseBody: (response) => response?.data?.response ?? response?.data ?? null,
  apiErrorMessage: (err, fallback) => err?.response?.data?.message || err?.message || fallback,
  isMissingGatewayRoute: (err) => err?.response?.status === 403 && /missing authentication token/i.test(String(err?.response?.data?.message || "")),
}));

const ok = (extra) => ({ data: { response: { status: "ok", message: "done", ...extra } } });
const fail = (extra) => ({ data: { response: { status: "error", ...extra } } });

describe("petServicesApi request shapes", () => {
  it("GET actions send cleaned query params on /petServices/{action}", async () => {
    apiClient.get.mockResolvedValue(ok({ record: [] }));
    await listPetRegistrations({ scope: "unassigned", status: "PENDING_VERIFICATION", pageNo: 2 });
    expect(apiClient.get).toHaveBeenCalledWith("/petServices/listPetRegistrations", { params: { unassigned: "true", status: "PENDING_VERIFICATION", pageNo: 2, pageSize: 20 } });
  });

  it("queue scopes map to unassigned / assignedTo / nothing", () => {
    expect(queueQuery({ scope: "mine", me: "agent-1" })).toEqual({ assignedTo: "agent-1", pageNo: 0, pageSize: 20 });
    expect(queueQuery({ scope: "all", status: "" })).toEqual({ pageNo: 0, pageSize: 20 });
    expect(queueQuery({ scope: "unassigned" }).unassigned).toBe("true");
  });

  it("applications 'all' leaves status out so the backend hides drafts", async () => {
    apiClient.get.mockResolvedValue(ok({ record: [{ uid: "a1" }] }));
    expect(await listInsuranceApplications({ scope: "all" })).toEqual([{ uid: "a1" }]);
    expect(apiClient.get.mock.calls[0][1].params).toEqual({ pageNo: 0, pageSize: 20 });
  });

  it("PUT/POST actions send the body", async () => {
    apiClient.put.mockResolvedValue(ok({ record: { uid: "r1" } }));
    await claimWorkItem("PET_REGISTRATION", "r1");
    expect(apiClient.put).toHaveBeenCalledWith("/petServices/claimWorkItem", { entityType: "PET_REGISTRATION", uid: "r1" }, { params: {} });
    await reviewPetRegistration("r1", { status: "VERIFIED", reason: "", note: undefined, documentReviews: [] });
    expect(apiClient.put).toHaveBeenLastCalledWith("/petServices/reviewPetRegistration", { uid: "r1", status: "VERIFIED" }, { params: {} });
  });

  it("appointments: day range ascending, internal notes flagged", async () => {
    apiClient.get.mockResolvedValue(ok({ record: [] }));
    await listAppointments({ centerId: "c1", from: 1, to: 2 });
    expect(apiClient.get.mock.calls[0][1].params).toEqual({ centerId: "c1", from: 1, to: 2, pageNo: 0, pageSize: 100, sortOrder: "asc" });
    apiClient.put.mockResolvedValue(ok({ record: {} }));
    await updateAppointmentStatus("b1", "CONFIRMED", { note: "see you", internal: true });
    expect(apiClient.put.mock.calls[0][1]).toEqual({ uid: "b1", status: "CONFIRMED", note: "see you", visibility: "INTERNAL" });
    await updateAppointmentStatus("b1", "REJECTED");
    expect(apiClient.put.mock.calls[1][1]).toEqual({ uid: "b1", status: "REJECTED" });
  });

  it("payment and policy bodies", async () => {
    apiClient.put.mockResolvedValue(ok({ record: {} }));
    await recordInsurancePayment("a1", { mode: "UPI", reference: "R1", amount: 4500, currency: "INR" });
    expect(apiClient.put.mock.calls[0][1]).toEqual({ uid: "a1", mode: "UPI", reference: "R1", amount: 4500, currency: "INR" });
    apiClient.post.mockResolvedValue(ok({ record: { status: "POLICY_ISSUED" }, policy: { uid: "p1" } }));
    const issued = await issueInsurancePolicy("a1", { policyNumber: "P-1", startDate: "2026-12-02", endDate: "2027-12-01", documents: [{ documentTypeCode: "POLICY_DOCUMENT", storagePath: "x" }] });
    expect(apiClient.post.mock.calls[0][1]).toEqual({ uid: "a1", policyNumber: "P-1", startDate: "2026-12-02", endDate: "2027-12-01", documents: [{ documentTypeCode: "POLICY_DOCUMENT", storagePath: "x" }] });
    expect(issued.policy.uid).toBe("p1");
  });

  it("the current certificate is the active one for the pet, not the newest or the first", async () => {
    apiClient.get.mockResolvedValue(ok({ record: [{ uid: "old", status: "VERIFIED", isActiveRegistration: false }, { uid: "now", status: "PENDING_VERIFICATION", isActiveRegistration: true }] }));
    expect((await getCurrentPetRegistration("p1")).uid).toBe("now");
    expect(apiClient.get).toHaveBeenCalledWith("/petServices/listPetRegistrations", { params: { petId: "p1", pageNo: 0, pageSize: 100 } });
    apiClient.get.mockResolvedValue(ok({ record: [{ uid: "old", isActiveRegistration: false }] }));
    expect(await getCurrentPetRegistration("p1")).toBeNull();
    expect(await getCurrentPetRegistration(undefined)).toBeNull();
  });

  it("detail reads keep canOpenDocuments", async () => {
    apiClient.get.mockResolvedValue(ok({ record: { uid: "r1" }, canOpenDocuments: true }));
    expect(await getPetRegistration("r1")).toEqual({ record: { uid: "r1" }, canOpenDocuments: true });
  });

  it("requirements save sends key, value and the loaded version", async () => {
    apiClient.put.mockResolvedValue(ok({ record: { version: 4 } }));
    await saveDocumentRequirementsSetting("INSURANCE_APPLICATION", [{ documentTypeCode: "OWNER_AADHAAR", required: true }], 3);
    expect(apiClient.put.mock.calls[0][1]).toEqual({ key: "DOCUMENT_REQUIREMENTS.INSURANCE_APPLICATION", value: [{ documentTypeCode: "OWNER_AADHAAR", required: true }], expectedVersion: 3 });
  });

  it("admins list ACTIVE and INACTIVE centers, sorted by name", async () => {
    apiClient.get.mockImplementation(async (url, { params }) => ok({ record: params.status === "ACTIVE" ? [{ uid: "2", name: "Noida" }] : [{ uid: "1", name: "Agra (closed)" }] }));
    expect((await listAllAppointmentCenters()).map((c) => c.uid)).toEqual(["1", "2"]);
    expect(apiClient.get.mock.calls.map((c) => c[1].params)).toEqual([
      { limit: 50, status: "ACTIVE" },
      { limit: 50, status: "INACTIVE" },
    ]);
  });
});

describe("every request function: method, action, params/body and what it returns", () => {
  // [name, call, method, action, expected params (GET) or body (PUT/POST), reply extras, expected result]
  const api = jest.requireActual("./petServicesApi");
  const R = { uid: "x" };
  const CASES = [
    ["getAgentQueueStats", () => api.getAgentQueueStats(), "get", "getAgentQueueStats", {}, {}, R],
    ["releaseWorkItem", () => api.releaseWorkItem("INSURANCE_APPLICATION", "a1"), "put", "releaseWorkItem", { entityType: "INSURANCE_APPLICATION", uid: "a1" }, {}, "payload"],
    ["assignWorkItem trims the agent", () => api.assignWorkItem("PET_REGISTRATION", "r1", "  agent-2 "), "put", "assignWorkItem", { entityType: "PET_REGISTRATION", uid: "r1", agentUserName: "agent-2" }, {}, R],
    ["getInsuranceApplication", () => api.getInsuranceApplication("a1"), "get", "getInsuranceApplication", { uid: "a1" }, { canOpenDocuments: false }, { record: R, canOpenDocuments: false }],
    ["updateInsuranceApplicationStatus", () => api.updateInsuranceApplicationStatus("a1", { status: "SENT_TO_INSURER", insurerReference: "INS-1", reason: "", note: "n" }), "put", "updateInsuranceApplicationStatus", { uid: "a1", status: "SENT_TO_INSURER", insurerReference: "INS-1", note: "n" }, {}, R],
    ["updateInsuranceApplicationStatus with reviews", () => api.updateInsuranceApplicationStatus("a1", { status: "DOCUMENTS_REQUESTED", reason: "r", documentReviews: [{ storagePath: "p", reviewStatus: "REJECTED", rejectionReason: "x" }] }), "put", "updateInsuranceApplicationStatus", { uid: "a1", status: "DOCUMENTS_REQUESTED", reason: "r", documentReviews: [{ storagePath: "p", reviewStatus: "REJECTED", rejectionReason: "x" }] }, {}, R],
    ["shareInsuranceQuote", () => api.shareInsuranceQuote("a1", [{ insurerName: "A" }], ""), "put", "shareInsuranceQuote", { uid: "a1", quotes: [{ insurerName: "A" }] }, {}, R],
    ["shareInsuranceQuote with note", () => api.shareInsuranceQuote("a1", [], "why"), "put", "shareInsuranceQuote", { uid: "a1", quotes: [], note: "why" }, {}, R],
    ["createPolicyUploadUrl", () => api.createPolicyUploadUrl("a1", "POLICY_DOCUMENT", "application/pdf"), "post", "createPolicyUploadUrl", { uid: "a1", documentTypeCode: "POLICY_DOCUMENT", contentType: "application/pdf" }, {}, R],
    ["issueInsurancePolicy without documents sends []", () => api.issueInsurancePolicy("a1", { policyNumber: "P", startDate: "s", endDate: "e" }), "post", "issueInsurancePolicy", { uid: "a1", policyNumber: "P", startDate: "s", endDate: "e", documents: [] }, {}, { record: R, policy: null }],
    ["getInsurancePolicy", () => api.getInsurancePolicy("p1"), "get", "getInsurancePolicy", { uid: "p1" }, {}, R],
    ["rescheduleAppointment", () => api.rescheduleAppointment("b1", "2026-12-10", "10:30"), "put", "rescheduleAppointment", { uid: "b1", date: "2026-12-10", slotStart: "10:30" }, {}, R],
    ["getAppointmentAvailability defaults to 7 days", () => api.getAppointmentAvailability("c1", "T", "2026-12-10"), "get", "getAppointmentAvailability", { centerId: "c1", appointmentType: "T", from: "2026-12-10", days: 7 }, {}, R],
    ["getDocumentUrl (owner path only)", () => api.getDocumentUrl("pet-docs/u/x.pdf"), "get", "getDocumentUrl", { path: "pet-docs/u/x.pdf" }, {}, R],
    ["getDocumentUrl (staff names the record)", () => api.getDocumentUrl("pet-docs/u/x.pdf", "INSURANCE_APPLICATION", "a1"), "get", "getDocumentUrl", { path: "pet-docs/u/x.pdf", entityType: "INSURANCE_APPLICATION", uid: "a1" }, {}, R],
    ["listDocumentRequirements", () => api.listDocumentRequirements("POLICY_ISSUANCE"), "get", "listDocumentRequirements", { process: "POLICY_ISSUANCE" }, {}, [R]],
    ["getPetServicesHealth", () => api.getPetServicesHealth(), "get", "getPetServicesHealth", {}, {}, R],
    ["listDocumentTypes (all for admins)", () => api.listDocumentTypes(), "get", "listDocumentTypes", {}, {}, [R]],
    ["listDocumentTypes (status)", () => api.listDocumentTypes("ACTIVE"), "get", "listDocumentTypes", { status: "ACTIVE" }, {}, [R]],
    ["saveDocumentType", () => api.saveDocumentType({ code: "A" }), "post", "saveDocumentType", { code: "A" }, {}, R],
    ["getDocumentRequirementsSetting", () => api.getDocumentRequirementsSetting("INSURANCE_APPLICATION"), "get", "getAppSetting", { key: "DOCUMENT_REQUIREMENTS.INSURANCE_APPLICATION" }, {}, R],
    ["listAppointmentTypes", () => api.listAppointmentTypes(), "get", "listAppointmentTypes", {}, {}, [R]],
    ["saveAppointmentType", () => api.saveAppointmentType({ code: "T" }), "post", "saveAppointmentType", { code: "T" }, {}, R],
    ["searchAppointmentCenters default limit", () => api.searchAppointmentCenters(), "get", "searchAppointmentCenters", { limit: 50 }, {}, [R]],
    ["searchAppointmentCenters filters", () => api.searchAppointmentCenters({ city: "Noida", limit: 5 }), "get", "searchAppointmentCenters", { limit: 5, city: "Noida" }, {}, [R]],
    ["saveAppointmentCenter", () => api.saveAppointmentCenter({ name: "C" }), "post", "saveAppointmentCenter", { name: "C" }, {}, R],
    ["listInsuranceApplications defaults", () => api.listInsuranceApplications(), "get", "listInsuranceApplications", { pageNo: 0, pageSize: 20 }, {}, [R]],
    ["listPetRegistrations by pet", () => api.listPetRegistrations({ petId: "p1", pageSize: 50 }), "get", "listPetRegistrations", { petId: "p1", pageNo: 0, pageSize: 50 }, {}, [R]],
  ];

  it.each(CASES)("%s", async (name, call, method, action, payload, extras, expected) => {
    const record = Array.isArray(expected) ? expected : expected && expected.record !== undefined ? expected.record : R;
    apiClient[method].mockResolvedValue(ok({ record, ...extras }));
    const result = await call();
    // GET sends (url, { params }); PUT/POST send (url, body, { params: {} }).
    const expectedCall = method === "get" ? [`/petServices/${action}`, { params: payload }] : [`/petServices/${action}`, payload, { params: {} }];
    expect(apiClient[method].mock.calls[0]).toEqual(expectedCall);
    // "payload" = the function returns the whole reply body (status + message), not just the record.
    expect(expected === "payload" ? { status: result.status } : result).toEqual(expected === "payload" ? { status: "ok" } : expected);
  });

  it("every exported request function is covered by a case above or another test", () => {
    const covered = new Set([
      ...CASES.map(([name]) => name.split(" ")[0]),
      "callPetService", "createPetServiceCaller", "claimWorkItem", "getPetRegistration", "getCurrentPetRegistration", "reviewPetRegistration", "recordInsurancePayment",
      "uploadPolicyDocument", "listAppointments", "updateAppointmentStatus", "saveDocumentRequirementsSetting", "listAllAppointmentCenters", "listPetRegistrations",
    ]);
    const pure = new Set(["PetServiceError", "cleanParams", "queueQuery", "requirementsKey", "isVersionConflict"]);
    const functions = Object.entries(api).filter(([n, v]) => typeof v === "function" && !pure.has(n)).map(([n]) => n);
    expect(functions.filter((n) => !covered.has(n))).toEqual([]);
  });

  it("createPetServiceCaller: each caller only knows its own action table", async () => {
    const ownerOnly = api.createPetServiceCaller({ bookAppointment: "post" });
    apiClient.post.mockResolvedValue(ok({ record: { uid: "b1" } }));
    expect((await ownerOnly("bookAppointment", { body: { petId: "p1" } })).record).toEqual({ uid: "b1" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/petServices/bookAppointment", { petId: "p1" }, { params: {} });
    await expect(ownerOnly("reviewPetRegistration")).rejects.toThrow("Unknown pet-services action reviewPetRegistration.");
    await expect(api.callPetService("bookAppointment")).rejects.toThrow("Unknown pet-services action bookAppointment.");
  });

  it("list functions return [] when the reply has no list", async () => {
    apiClient.get.mockResolvedValue(ok({ record: null }));
    expect(await api.listAppointmentTypes()).toEqual([]);
    apiClient.get.mockResolvedValue(ok({}));
    expect(await api.listDocumentTypes()).toEqual([]);
  });
});

describe("pure helpers", () => {
  it("cleanParams drops empty values but keeps 0 and false", () => {
    expect(cleanParams({ a: undefined, b: null, c: "", d: 0, e: false, f: "x" })).toEqual({ d: 0, e: false, f: "x" });
    expect(cleanParams()).toEqual({});
  });
  it("requirementsKey", () => expect(requirementsKey("POLICY_ISSUANCE")).toBe("DOCUMENT_REQUIREMENTS.POLICY_ISSUANCE"));
  it("PetServiceError keeps only list details", () => {
    const err = new PetServiceError("", { allowedStatuses: "x", errors: null });
    expect(err.message).toBe("Request failed.");
    expect(err.allowedStatuses).toBeNull();
    expect(err.errors).toBeNull();
    expect(err.name).toBe("PetServiceError");
  });
});

describe("petServicesApi errors", () => {
  it("prototype names are not actions", async () => {
    for (const name of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
      await expect(callPetService(name)).rejects.toThrow(/Unknown pet-services action/);
    }
  });

  it("transport errors keep the backend message and details", async () => {
    apiClient.post.mockRejectedValue({ response: { status: 500, data: { message: "Internal", response: { allowedStatuses: ["PAID"] } } } });
    const err = await callPetService("issueInsurancePolicy", { body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(PetServiceError);
    expect(err.message).toBe("Internal");
    expect(err.allowedStatuses).toEqual(["PAID"]);
  });

  it("a reply without status ok is an error even on HTTP 200", async () => {
    apiClient.get.mockResolvedValue({ data: { response: { message: "Weird" } } });
    await expect(callPetService("getAgentQueueStats")).rejects.toThrow("Weird");
    apiClient.get.mockResolvedValue({ data: null });
    await expect(callPetService("getAgentQueueStats")).rejects.toThrow("Request failed.");
  });

  it("a network failure without a response gets the fallback", async () => {
    apiClient.get.mockRejectedValue({});
    await expect(callPetService("getAgentQueueStats")).rejects.toThrow("We couldn't reach the server.");
  });

  it("status:error becomes a PetServiceError with the backend details", async () => {
    apiClient.put.mockResolvedValue(fail({ message: "Not allowed.", allowedStatuses: ["REJECTED"], errors: [{ code: "X" }], checklist: [{ documentTypeCode: "A" }] }));
    const err = await callPetService("updateInsuranceApplicationStatus", { body: { uid: "a" } }).catch((e) => e);
    expect(err).toBeInstanceOf(PetServiceError);
    expect(err.message).toBe("Not allowed.");
    expect(err.allowedStatuses).toEqual(["REJECTED"]);
    expect(err.errors).toEqual([{ code: "X" }]);
    expect(err.checklist).toEqual([{ documentTypeCode: "A" }]);
  });

  it("a missing gateway route gets a clear message", async () => {
    apiClient.get.mockRejectedValue({ response: { status: 403, data: { message: "Missing Authentication Token" } } });
    await expect(callPetService("getAgentQueueStats")).rejects.toThrow(/missing \/petServices route/);
  });

  it("unknown actions are refused before any request", async () => {
    await expect(callPetService("dropEverything")).rejects.toThrow(/Unknown pet-services action/);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("isVersionConflict spots the optimistic-lock refusal", () => {
    expect(isVersionConflict(new Error("Setting was changed by someone else. Reload and try again."))).toBe(true);
    expect(isVersionConflict(new Error("Unknown process X."))).toBe(false);
  });
});

describe("uploadPolicyDocument", () => {
  const link = { uploadUrl: "https://storage.example/signed", method: "PUT", headers: { "Content-Type": "application/pdf", "x-goog-content-length-range": "0,5242880" }, storagePath: "pet-docs-staff/policies/a1/policy_document-1.pdf", maxSizeMB: 5 };
  const file = { name: "policy.pdf", type: "application/pdf", size: 1000 };

  it("PUTs the file with exactly the signed headers and returns the storage path", async () => {
    apiClient.post.mockResolvedValue(ok({ record: link }));
    const fetchImpl = jest.fn(async () => ({ ok: true, status: 200 }));
    expect(await uploadPolicyDocument("a1", "POLICY_DOCUMENT", file, fetchImpl)).toBe(link.storagePath);
    expect(apiClient.post).toHaveBeenCalledWith("/petServices/createPolicyUploadUrl", { uid: "a1", documentTypeCode: "POLICY_DOCUMENT", contentType: "application/pdf" }, { params: {} });
    expect(fetchImpl).toHaveBeenCalledWith(link.uploadUrl, { method: "PUT", headers: link.headers, body: file });
  });

  it("refuses files over the limit before uploading, and reports failed uploads", async () => {
    apiClient.post.mockResolvedValue(ok({ record: link }));
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 400 }));
    await expect(uploadPolicyDocument("a1", "POLICY_DOCUMENT", { ...file, size: 6 * 1024 * 1024 }, fetchImpl)).rejects.toThrow(/larger than 5 MB/);
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(uploadPolicyDocument("a1", "POLICY_DOCUMENT", file, fetchImpl)).rejects.toThrow(/HTTP 400/);
  });
});
