import { deleteZealAsAdmin, fetchAllZeals, moderateZeal, moderationState } from "./zealModerationApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { errorResponse, httpError, missingRouteError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe("moderationState", () => {
  it("published when verified", () => {
    expect(moderationState({ verified: true })).toMatchObject({ key: "PUBLISHED", last: null });
  });

  it("rejected / blocked from the latest moderation comment", () => {
    const zeal = { comments: [{ action: "block", time: 5 }, { action: "approve", time: 1 }, { text: "nice" }, null] };
    expect(moderationState(zeal)).toMatchObject({ key: "REJECTED", label: "Blocked", last: { action: "block", time: 5 } });
    expect(moderationState({ comments: [{ action: "reject", time: 1 }] }).label).toBe("Rejected");
    expect(moderationState({ comments: [{ action: "REMOVE" }] }).key).toBe("REJECTED");
  });

  it("pending otherwise", () => {
    expect(moderationState({ comments: [{ action: "approve" }] }).key).toBe("PENDING");
    expect(moderationState(null).key).toBe("PENDING");
  });
});

it("fetchAllZeals: only records with uid, newest first (crdt or time)", async () => {
  fetchEntireCollection.mockResolvedValue([{ uid: "a", crdt: 1 }, { uid: "b", time: 3 }, { name: "x" }, null, { uid: "c" }]);
  await expect(fetchAllZeals("VIDEO")).resolves.toEqual([{ uid: "b", time: 3 }, { uid: "a", crdt: 1 }, { uid: "c" }]);
  expect(fetchEntireCollection).toHaveBeenCalledWith("/videoZeal");
});

describe("moderateZeal", () => {
  it("rejects unknown kinds/actions and missing reasons before any call", async () => {
    await expect(moderateZeal("AUDIO", "z1", "approve")).rejects.toThrow("Unknown moderation action.");
    await expect(moderateZeal("IMAGE", "z1", "delete")).rejects.toThrow("Unknown moderation action.");
    await expect(moderateZeal("IMAGE", "z1", "reject", "  ")).rejects.toThrow("Add a reason");
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  it("uses the supervisor route with a default comment on approve", async () => {
    apiClient.put.mockResolvedValue(okResponse(null));
    await expect(moderateZeal("IMAGE", "z1", "approve")).resolves.toEqual({ fallbackUsed: false });
    expect(apiClient.put).toHaveBeenCalledWith("/supervisorOperations/staticZeal/approve", null, { params: { uid: "z1", comments: "Approved by admin" } });
    await moderateZeal("VIDEO", "z2", "block", " spam ");
    expect(apiClient.put).toHaveBeenLastCalledWith("/supervisorOperations/videoZeal/block", null, { params: { uid: "z2", comments: "spam" } });
  });

  it("supervisor errors other than a missing route surface without fallback", async () => {
    apiClient.put.mockResolvedValueOnce(errorResponse("Not authorized"));
    await expect(moderateZeal("IMAGE", "z1", "approve")).rejects.toThrow("Not authorized");
    expect(apiClient.put).toHaveBeenCalledTimes(1);
  });

  it("falls back to /admin/verify when the gateway route is missing", async () => {
    apiClient.put.mockRejectedValueOnce(missingRouteError()).mockResolvedValueOnce(okResponse(null));
    await expect(moderateZeal("VIDEO", "z1", "reject", "nsfw")).resolves.toEqual({ fallbackUsed: true });
    expect(apiClient.put).toHaveBeenLastCalledWith("/admin/verify/video_zeal", null, { params: { uid: "z1", verified: "false" } });
  });

  it("fallback: 'already has same verified status' is success, other errors throw", async () => {
    apiClient.put.mockRejectedValueOnce(missingRouteError()).mockResolvedValueOnce(errorResponse("Record already has same verified status"));
    await expect(moderateZeal("IMAGE", "z1", "unblock")).resolves.toEqual({ fallbackUsed: true });
    apiClient.put.mockRejectedValueOnce(missingRouteError()).mockRejectedValueOnce(httpError(500, {}, ""));
    await expect(moderateZeal("IMAGE", "z1", "unblock")).rejects.toThrow("We couldn't update this post.");
  });
});

it("deleteZealAsAdmin deletes by encoded uid and surfaces errors", async () => {
  apiClient.delete.mockResolvedValueOnce(okResponse(null));
  await deleteZealAsAdmin("IMAGE", "z 1");
  expect(apiClient.delete).toHaveBeenCalledWith("/staticZeal/z%201");
  apiClient.delete.mockResolvedValueOnce(errorResponse(""));
  await expect(deleteZealAsAdmin("IMAGE", "z1")).rejects.toThrow("We couldn't delete this post.");
});
