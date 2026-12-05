import {
  ADMIN_RECORD_TYPES,
  asksReasonOnUnverify,
  hasRecordActions,
  isRecordVerified,
  removeRecord,
  setRecordVerified,
  verifiedPatch,
} from "./adminRecordActions";
import { apiClient } from "../Api/apiClient";
import { updatePlace } from "../places/updatePlace";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../places/updatePlace", () => ({ updatePlace: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it("covers every Master Controls list except users", () => {
  ["vets", "creche", "serviceProviders", "ngo", "activists", "market", "places", "placesPending"].forEach((t) => expect(hasRecordActions(t)).toBe(true));
  expect(hasRecordActions("users")).toBe(false);
});

it("reads verification from `verified` (true or 'true'), and from status for places", () => {
  expect(isRecordVerified("vets", { verified: true })).toBe(true);
  expect(isRecordVerified("ngo", { verified: "true" })).toBe(true);
  expect(isRecordVerified("ngo", { verified: false })).toBe(false);
  expect(isRecordVerified("vets", undefined)).toBe(false);
  expect(isRecordVerified("places", { status: "PUBLISHED", verified: false })).toBe(true);
  expect(isRecordVerified("placesPending", { status: "PENDING_REVIEW", verified: true })).toBe(false);
  expect(verifiedPatch("vets", 1)).toEqual({ verified: true });
  expect(verifiedPatch("places", false)).toEqual({ status: "PENDING_REVIEW" });
  expect(asksReasonOnUnverify("market")).toBe(true);
  expect(asksReasonOnUnverify("places")).toBe(false);
});

describe("setRecordVerified", () => {
  it.each([
    ["vets", "vets"],
    ["creche", "creches"],
    ["serviceProviders", "services"],
    ["ngo", "ngo"],
    ["activists", "activists"],
    ["market", "market"],
  ])("%s → PUT /admin/verify/%s", async (type, verifyType) => {
    apiClient.put.mockResolvedValue(okResponse(null));
    await setRecordVerified(type, "u1", true, "ignored on verify");
    expect(apiClient.put).toHaveBeenCalledWith(`/admin/verify/${verifyType}`, null, { params: { uid: "u1", verified: "true" } });
  });

  it("sends a trimmed reason only when unverifying with one", async () => {
    apiClient.put.mockResolvedValue(okResponse(null));
    await setRecordVerified("market", "m1", false, " fake shop ");
    expect(apiClient.put).toHaveBeenLastCalledWith("/admin/verify/market", null, { params: { uid: "m1", verified: "false", reason: "fake shop" } });
    await setRecordVerified("market", "m1", false, "  ");
    expect(apiClient.put).toHaveBeenLastCalledWith("/admin/verify/market", null, { params: { uid: "m1", verified: "false" } });
  });

  it("places change status through managePlaces instead", async () => {
    await setRecordVerified("placesPending", "p1", true);
    expect(updatePlace).toHaveBeenCalledWith("p1", { status: "PUBLISHED" });
    await setRecordVerified("places", "p1", false, "reason is not sent");
    expect(updatePlace).toHaveBeenLastCalledWith("p1", { status: "PENDING_REVIEW" });
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  it("throws the server's refusal (200 + status error, or HTTP error)", async () => {
    apiClient.put.mockResolvedValueOnce(errorResponse("Not authorized"));
    await expect(setRecordVerified("vets", "v1", true)).rejects.toThrow("Not authorized");
    apiClient.put.mockResolvedValueOnce(errorResponse(""));
    await expect(setRecordVerified("vets", "v1", true)).rejects.toThrow("We couldn't update verification.");
    apiClient.put.mockRejectedValueOnce({ response: { data: { message: "Forbidden" } } });
    await expect(setRecordVerified("vets", "v1", true)).rejects.toThrow("Forbidden");
  });
});

describe("removeRecord", () => {
  it.each([
    ["vets", "/vets/v%201"],
    ["creche", "/creches/v%201"],
    ["serviceProviders", "/services/v%201"],
    ["ngo", "/ngo/v%201"],
    ["activists", "/crud/activists/v%201"],
    ["market", "/crud/market/v%201"],
  ])("%s → DELETE %s", async (type, path) => {
    apiClient.delete.mockResolvedValue(okResponse(null));
    await removeRecord(type, "v 1");
    expect(apiClient.delete).toHaveBeenCalledWith(path);
  });

  it("places use managePlaces/delete", async () => {
    apiClient.delete.mockResolvedValue(okResponse(null));
    await removeRecord("placesPending", "p1");
    expect(apiClient.delete).toHaveBeenCalledWith("/managePlaces/delete", { params: { uid: "p1" } });
  });

  it("throws the server's refusal, or a message naming the record type", async () => {
    apiClient.delete.mockResolvedValueOnce(errorResponse("Service has already been removed."));
    await expect(removeRecord("vets", "v1")).rejects.toThrow("Service has already been removed.");
    apiClient.delete.mockResolvedValueOnce(errorResponse(""));
    await expect(removeRecord("market", "m1")).rejects.toThrow("We couldn't delete this pet shop.");
  });

  it("every type has a noun for its messages", () => {
    Object.values(ADMIN_RECORD_TYPES).forEach((c) => expect(c.noun).toEqual(expect.any(String)));
  });
});
