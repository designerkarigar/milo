import { apiClient } from "../Api/apiClient";
import { loggedInUser } from "../Users/loggedInUser";
import { auth } from "../../../firebase";
import * as api from "./ownerPetServicesApi";

jest.mock("../Api/apiClient", () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  responseBody: (response) => response?.data?.response,
  apiErrorMessage: (err, fallback) => err?.message || fallback,
  isMissingGatewayRoute: () => false,
}));
jest.mock("../Users/loggedInUser", () => ({ loggedInUser: jest.fn() }));
jest.mock("../../../firebase", () => ({ auth: { currentUser: null }, privateDocsStorage: { bucket: "private" } }));
jest.mock("firebase/storage", () => ({ ref: jest.fn(), uploadBytes: jest.fn() }));
const { ref } = jest.requireMock("firebase/storage");

const ok = (extra) => ({ data: { response: { status: "ok", message: "ok", ...extra } } });

beforeEach(() => {
  jest.clearAllMocks();
  api.resetDocumentOwner();
  ref.mockImplementation((storage, path) => ({ storage, path })); // CRA resets mock implementations per test
  auth.currentUser = { uid: "fb-uid" };
  loggedInUser.mockResolvedValue({ userName: "member", _idpUserName: "fb-uid" });
});

describe("owner actions", () => {
  it("journey, booking, certificate and insurance calls send the backend's fields", async () => {
    apiClient.get.mockResolvedValue(ok({ record: { petId: "p1", nextActions: [] } }));
    expect(await api.getPetJourney("p1")).toEqual({ petId: "p1", nextActions: [] });
    expect(apiClient.get).toHaveBeenLastCalledWith("/petServices/getPetInsuranceJourney", { params: { petId: "p1" } });

    apiClient.post.mockResolvedValue(ok({ record: { uid: "b1", bookingStatus: "CREATED" } }));
    await api.bookAppointment({ centerId: "c1", appointmentType: "MUN", petId: "p1", date: "2026-12-10", slotStart: "10:00", documents: [], notes: "  " });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/petServices/bookAppointment",
      { centerId: "c1", appointmentType: "MUN", petId: "p1", date: "2026-12-10", slotStart: "10:00" },
      { params: {} }
    );

    const doc = { documentTypeCode: "REG", storagePath: "pet-docs/fb-uid/x.pdf", fileName: "x.pdf", reviewStatus: "PENDING" };
    await api.submitPetRegistration({ petId: "p1", source: "SELF_OBTAINED", corporationName: "N", registrationNumber: "R-1", issueDate: "2026-01-01", documents: [doc] });
    expect(apiClient.post.mock.calls.at(-1)[1].documents).toEqual([{ documentTypeCode: "REG", storagePath: "pet-docs/fb-uid/x.pdf" }]);

    apiClient.put.mockResolvedValue(ok({ record: { uid: "a1", status: "DRAFT" }, checklist: [{ documentTypeCode: "REG" }], readyToSubmit: true }));
    expect(await api.updateInsuranceDraft("a1", { documents: [{ ...doc, issuedAt: 5 }] })).toEqual({ record: { uid: "a1", status: "DRAFT" }, checklist: [{ documentTypeCode: "REG" }], readyToSubmit: true });
    expect(apiClient.put.mock.calls.at(-1)[1]).toEqual({ uid: "a1", documents: [{ documentTypeCode: "REG", storagePath: "pet-docs/fb-uid/x.pdf", issuedAt: 5 }] });

    await api.submitInsuranceApplication("a1", "2026-11-v1");
    expect(apiClient.put.mock.calls.at(-1)).toEqual(["/petServices/submitInsuranceApplication", { uid: "a1", consent: { accepted: true, version: "2026-11-v1" } }, { params: {} }]);
    await api.cancelAppointment("b1");
    expect(apiClient.put.mock.calls.at(-1)[1]).toEqual({ uid: "b1", status: "CANCELED" });
    await api.withdrawInsuranceApplication("a1", " moved ");
    expect(apiClient.put.mock.calls.at(-1)[1]).toEqual({ uid: "a1", reason: "moved" });
  });

  it("backend refusals reach the screen with their details", async () => {
    apiClient.put.mockResolvedValue({ data: { response: { status: "error", message: "Some documents are missing or invalid.", errors: [{ message: "Pet photo is required." }] } } });
    await expect(api.submitInsuranceApplication("a1", "v")).rejects.toMatchObject({ message: "Some documents are missing or invalid.", errors: [{ message: "Pet photo is required." }] });
  });

  it("owner pages can't call staff actions", async () => {
    await expect(api.callOwnerService("reviewPetRegistration")).rejects.toThrow(/Unknown pet-services action/);
    expect(api.OWNER_ACTION_METHODS).not.toHaveProperty("shareInsuranceQuote");
  });
});

describe("uploadPrivateDocument", () => {
  const requirement = { documentTypeCode: "OWNER_AADHAAR", label: "Aadhaar", allowedMimeTypes: ["application/pdf"], maxSizeMB: 1 };
  const file = { name: "aadhaar.pdf", type: "application/pdf", size: 1000 };

  it("uploads to the member's own folder in the private bucket and returns the reference", async () => {
    const upload = jest.fn().mockResolvedValue({});
    const reference = await api.uploadPrivateDocument({ file, requirement, process: "INSURANCE_APPLICATION", petId: "p1", issuedAt: 99 }, upload);
    expect(reference.storagePath).toMatch(/^pet-docs\/fb-uid\/insurance_application\/p1\/owner_aadhaar-\d+-\d+\.pdf$/);
    expect(reference).toMatchObject({ documentTypeCode: "OWNER_AADHAAR", fileName: "aadhaar.pdf", issuedAt: 99 });
    const [target, body, metadata] = upload.mock.calls[0];
    expect(target).toEqual({ storage: { bucket: "private" }, path: reference.storagePath });
    expect(body).toBe(file);
    expect(metadata).toEqual({ contentType: "application/pdf" });
  });

  it("checks the file first, and needs a Firebase session that matches the Milo account", async () => {
    const upload = jest.fn();
    await expect(api.uploadPrivateDocument({ file: { ...file, type: "image/gif" }, requirement }, upload)).rejects.toThrow(/allowed file types/);
    auth.currentUser = null;
    await expect(api.uploadPrivateDocument({ file, requirement }, upload)).rejects.toThrow(/Sign in with your Milo account/);
    auth.currentUser = { uid: "someone-else" };
    await expect(api.uploadPrivateDocument({ file, requirement }, upload)).rejects.toThrow(/couldn't match your sign-in/);
    expect(upload).not.toHaveBeenCalled();
  });

  it("storage failures reach the member as plain messages (never the SDK text with the storage path)", async () => {
    const refused = Object.assign(new Error("Firebase Storage: User does not have permission to access 'pet-docs/fb-uid/x.pdf'. (storage/unauthorized)"), { code: "storage/unauthorized" });
    const err = await api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, jest.fn().mockRejectedValue(refused)).catch((e) => e);
    expect(err.message).toBe("The upload was refused. Check the file type and size, then sign in again and retry.");
    expect(err.message).not.toMatch(/pet-docs/);
    expect(api.storageUploadMessage({ code: "storage/retry-limit-exceeded" })).toMatch(/connection/);
  });

  it("another member signing in on the same tab gets their own folder (no stale cache)", async () => {
    const upload = jest.fn().mockResolvedValue({});
    await api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload);
    auth.currentUser = { uid: "second-uid" };
    loggedInUser.mockResolvedValue({ userName: "second", _idpUserName: "second-uid" });
    const ref2 = await api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload);
    expect(ref2.storagePath).toMatch(/^pet-docs\/second-uid\//);
    expect(loggedInUser).toHaveBeenCalledTimes(2);
  });

  it("a failed /loggedInUser lookup is retried next time", async () => {
    const upload = jest.fn().mockResolvedValue({});
    loggedInUser.mockRejectedValueOnce(new Error("Network Error"));
    await expect(api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload)).rejects.toThrow("Network Error");
    await expect(api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload)).resolves.toMatchObject({ documentTypeCode: "OWNER_AADHAAR" });
  });

  it("asks /loggedInUser once for the folder id", async () => {
    const upload = jest.fn().mockResolvedValue({});
    await api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload);
    await api.uploadPrivateDocument({ file, requirement, process: "X", petId: "p" }, upload);
    expect(loggedInUser).toHaveBeenCalledTimes(1);
  });
});
