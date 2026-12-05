import {
  CLAIM_CLOSE_REASON_MAX,
  ClaimsSentUnavailableError,
  acceptMatchRequest,
  closeClaimAsAdmin,
  createFoundPetMatchRequest,
  fetchAllClaimsAsAdmin,
  fetchIncomingMatchRequests,
  fetchSentMatchRequests,
  parseClaimApiError,
  patchClaimRequestStatus,
  rejectMatchRequest,
} from "./lostFoundMatchRequestApi";
import { filterActiveLostReports, getClaimRequestId, normalizeMatchRequestRow, normalizeMatchRequestStatus } from "./lostFoundMatchRequestUtils";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, missingRouteError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Others/resolveS3Url", () => ({ resolveS3UrlForDisplay: (u) => u, parseAwsS3HttpUrlToObjectKey: () => null }));

beforeEach(() => jest.clearAllMocks());

describe("claim API", () => {
  it("create: requires the found report; sends the trimmed message and optional lost report", async () => {
    await expect(createFoundPetMatchRequest("", {})).rejects.toThrow("Missing found report id");
    expect(apiClient.post).not.toHaveBeenCalled();
    apiClient.post.mockResolvedValue(okResponse({ _id: "c1", status: "PENDING" }));
    await expect(createFoundPetMatchRequest(" f1 ", { message: " mine! ", lostReportUid: "l1" })).resolves.toEqual({ _id: "c1", status: "PENDING" });
    expect(apiClient.post.mock.calls[0][0]).toBe("/claim-requests");
    expect(apiClient.post.mock.calls[0][1]).toEqual({ foundReportId: "f1", message: "mine!", lostReportId: "l1" });
    await createFoundPetMatchRequest(null, { foundReportId: "f2" });
    expect(apiClient.post.mock.calls[1][1]).toEqual({ foundReportId: "f2", message: "" });
  });

  it("record parsing handles the response shapes the gateway returns", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { record: { _id: "a" } } });
    await expect(createFoundPetMatchRequest("f", {})).resolves.toEqual({ _id: "a" });
    apiClient.post.mockResolvedValueOnce({ data: { response: { status: "ok", message: "x" } } });
    await expect(createFoundPetMatchRequest("f", {})).resolves.toEqual({ status: "ok", message: "x" });
    apiClient.post.mockResolvedValueOnce({ data: { other: 1 } });
    await expect(createFoundPetMatchRequest("f", {})).resolves.toEqual({ other: 1 });
    apiClient.post.mockResolvedValueOnce({ data: null });
    await expect(createFoundPetMatchRequest("f", {})).resolves.toBeNull();
  });

  it("lists: received, admin scope=all, and the many list shapes", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ _id: "c1" }]));
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([{ _id: "c1" }]);
    expect(apiClient.get.mock.calls[0][0]).toBe("/claim-requests/received");
    apiClient.get.mockResolvedValueOnce({ data: [{ _id: "c2" }] });
    await expect(fetchAllClaimsAsAdmin()).resolves.toEqual([{ _id: "c2" }]);
    expect(apiClient.get.mock.calls[1][1].params).toEqual({ scope: "all" });
    apiClient.get.mockResolvedValueOnce({ data: { record: [1] } });
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([1]);
    apiClient.get.mockResolvedValueOnce({ data: { response: [2] } });
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([2]);
    apiClient.get.mockResolvedValueOnce({ data: { claims: [3] } });
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([3]);
    apiClient.get.mockResolvedValueOnce({ data: { nothing: true } });
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([]);
    apiClient.get.mockResolvedValueOnce({ data: "x" });
    await expect(fetchIncomingMatchRequests()).resolves.toEqual([]);
  });

  it("sent claims: a missing gateway route becomes a friendly 'not available yet' error", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ _id: "s1" }]));
    await expect(fetchSentMatchRequests()).resolves.toEqual([{ _id: "s1" }]);
    apiClient.get.mockRejectedValueOnce(missingRouteError());
    await expect(fetchSentMatchRequests()).rejects.toBeInstanceOf(ClaimsSentUnavailableError);
    apiClient.get.mockRejectedValueOnce(httpError(500));
    await expect(fetchSentMatchRequests()).rejects.toThrow("status code 500");
  });

  it("status updates: only ACCEPTED or REJECTED, on a given claim id", async () => {
    await expect(patchClaimRequestStatus("", "ACCEPTED")).rejects.toThrow("Missing claim id");
    await expect(patchClaimRequestStatus("c1", "CANCELLED")).rejects.toThrow("Invalid claim status");
    expect(apiClient.patch).not.toHaveBeenCalled();
    apiClient.patch.mockResolvedValue(okResponse({ _id: "c 1", status: "ACCEPTED" }));
    await acceptMatchRequest("c 1");
    expect(apiClient.patch.mock.calls[0].slice(0, 2)).toEqual(["/claim-requests/c%201", { status: "ACCEPTED" }]);
    await rejectMatchRequest("c1");
    expect(apiClient.patch.mock.calls[1][1]).toEqual({ status: "REJECTED" });
    await patchClaimRequestStatus("c1", " accepted ");
    expect(apiClient.patch.mock.calls[2][1]).toEqual({ status: "ACCEPTED" });
  });

  it("admin close: needs an id and a reason (≤ 500); sends CANCELLED + the trimmed reason; surfaces API errors", async () => {
    await expect(closeClaimAsAdmin("", "x")).rejects.toThrow("Missing claim id");
    await expect(closeClaimAsAdmin("c1", "  ")).rejects.toThrow("Give a reason for closing this claim.");
    await expect(closeClaimAsAdmin("c1", "x".repeat(CLAIM_CLOSE_REASON_MAX + 1))).rejects.toThrow("under 500 characters");
    expect(apiClient.patch).not.toHaveBeenCalled();
    apiClient.patch.mockResolvedValueOnce(okResponse({ _id: "c 1", status: "CANCELLED" }));
    await expect(closeClaimAsAdmin("c 1", " Fake claim ")).resolves.toEqual({ _id: "c 1", status: "CANCELLED" });
    expect(apiClient.patch.mock.calls[0].slice(0, 2)).toEqual(["/claim-requests/c%201", { status: "CANCELLED", reason: "Fake claim" }]);
    apiClient.patch.mockResolvedValueOnce(errorResponse("A REJECTED claim request can't be closed"));
    await expect(closeClaimAsAdmin("c1", "r")).rejects.toThrow("A REJECTED claim request can't be closed");
    apiClient.patch.mockRejectedValueOnce(httpError(403, { message: "Only admins can close a claim request" }));
    await expect(closeClaimAsAdmin("c1", "r")).rejects.toThrow("Only admins can close a claim request");
    apiClient.patch.mockRejectedValueOnce(new Error(""));
    await expect(closeClaimAsAdmin("c1", "r")).rejects.toThrow("We couldn't close this claim.");
  });

  it("error messages from the body, the nested response, or the error itself", () => {
    expect(parseClaimApiError(httpError(400, { message: " Only the finder can decide " }))).toBe("Only the finder can decide");
    expect(parseClaimApiError(httpError(400, { response: { message: "nested" } }))).toBe("nested");
    expect(parseClaimApiError(httpError(400, {}, "fallback msg"))).toBe("fallback msg");
    expect(parseClaimApiError(new Error("plain"))).toBe("plain");
    expect(parseClaimApiError(null)).toBe("Something went wrong.");
  });
});

describe("claim rows", () => {
  it("status chips: accepted / rejected / cancelled; anything else is pending", () => {
    expect(normalizeMatchRequestStatus("approved")).toBe("ACCEPTED");
    expect(normalizeMatchRequestStatus("DECLINED")).toBe("REJECTED");
    expect(normalizeMatchRequestStatus("withdrawn")).toBe("CANCELLED");
    expect(normalizeMatchRequestStatus("CANCELED")).toBe("CANCELLED");
    expect(normalizeMatchRequestStatus("")).toBe("PENDING");
  });

  it("claim id prefers _id ($oid or plain), then other id fields", () => {
    expect(getClaimRequestId({ _id: { $oid: "o1" } })).toBe("o1");
    expect(getClaimRequestId({ _id: "m1", uid: "u" })).toBe("m1");
    expect(getClaimRequestId({ claim_id: "c1" })).toBe("c1");
    expect(getClaimRequestId(null)).toBe("");
  });

  it("normalises a row with embedded reports", () => {
    const row = normalizeMatchRequestRow({
      _id: "c1", status: "approved", note: "That's Bruno", requester_name: "Asha", createdAt: Date.now() - 5 * 60000,
      foundReport: { uid: "f1", name: "Brown dog", photos: ["f.jpg"] }, lostReport: { uid: "l1", name: "Bruno" }, roomId: "r1",
    });
    expect(row).toMatchObject({
      id: "c1", foundUid: "f1", foundPetName: "Brown dog", foundPhotoUrl: "f.jpg", requesterName: "Asha", message: "That's Bruno",
      status: "ACCEPTED", timeLabel: "5m ago", lostReport: { uid: "l1", name: "Bruno" }, chatRoomId: "r1",
    });
  });

  it("falls back to flat fields and placeholders", () => {
    const row = normalizeMatchRequestRow({ foundReportId: "f9", lostPetName: "Kitty", lost_report_id: "l9" });
    expect(row).toMatchObject({ id: "", foundUid: "f9", foundPetName: "Found pet", requesterName: "MILO member", status: "PENDING", timeLabel: "—", lostReport: { name: "Kitty", uid: "l9" } });
    expect(Number.isNaN(row.createdMs)).toBe(true);
    expect(normalizeMatchRequestRow({}).lostReport).toBeNull();
    expect(normalizeMatchRequestRow(null)).toBeNull();
  });

  it("re-exports the active-lost filter", () => {
    expect(filterActiveLostReports([{ status: "LOST" }, { status: "FOUND" }])).toEqual([{ status: "LOST" }]);
  });
});
