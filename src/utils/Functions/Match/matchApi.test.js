import {
  acceptMatchRequest,
  blockPetForMatching,
  cancelMatchRequest,
  fetchMatchRequests,
  findMatchPets,
  markNotInterested,
  rejectMatchRequest,
  sendMatchRequest,
  setMatchingDiscovery,
  unblockPetForMatching,
} from "./matchApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../Pets/getPetById", () => ({ getPetById: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe("findMatchPets", () => {
  it("sends only the filters that are set, with the matching pet as `uid`", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ uid: "p2" }]));
    await expect(findMatchPets({ forPetUid: "p1", petType: "Dog", breed: " ", gender: null, pageNo: 2 })).resolves.toEqual([{ uid: "p2" }]);
    expect(apiClient.get).toHaveBeenCalledWith("/match/find", { params: { useQueryFilter: true, pageNo: 2, pageSize: 10, uid: "p1", petType: "Dog" } });
    await findMatchPets();
    expect(apiClient.get).toHaveBeenLastCalledWith("/match/find", { params: { useQueryFilter: true, pageNo: 1, pageSize: 10 } });
  });
});

describe("request actions", () => {
  it.each([
    ["send", () => sendMatchRequest("a", "b"), "post", "/match/sendRequest", { fromPetUID: "a", toPetUID: "b" }],
    ["not interested", () => markNotInterested("a", "b"), "put", "/match/noMatch", { fromPetUID: "a", toPetUID: "b" }],
    ["accept", () => acceptMatchRequest("m1"), "put", "/match/acceptRequest", { uid: "m1" }],
    ["reject", () => rejectMatchRequest("m1"), "put", "/match/rejectRequest", { uid: "m1" }],
    ["cancel", () => cancelMatchRequest("m1"), "put", "/match/cancelRequest", { uid: "m1" }],
    ["block", () => blockPetForMatching("a", "b"), "put", "/match/block", { fromPetUID: "a", blockedPets: "b" }],
    ["unblock", () => unblockPetForMatching("a", "b"), "put", "/match/unblock", { fromPetUID: "a", blockedPets: "b" }],
    ["enable", () => setMatchingDiscovery("p1", true), "put", "/match/enable", { uid: "p1" }],
    ["disable", () => setMatchingDiscovery("p1", false), "put", "/match/disable", { uid: "p1" }],
  ])("%s calls the right route and returns the payload", async (_name, call, method, path, body) => {
    apiClient[method].mockResolvedValue(okResponse({ uid: "m1" }));
    await expect(call()).resolves.toMatchObject({ status: "ok" });
    expect(apiClient[method]).toHaveBeenCalledWith(path, body);
  });

  it("server refusals keep the backend message (e.g. the 30-day resend rule)", async () => {
    apiClient.post.mockResolvedValue(errorResponse("A request was already sent in the last 30 days."));
    await expect(sendMatchRequest("a", "b")).rejects.toThrow("already sent in the last 30 days");
    apiClient.put.mockRejectedValue(httpError(500, {}, ""));
    await expect(acceptMatchRequest("m1")).rejects.toThrow("Could not accept the request.");
  });
});

describe("fetchMatchRequests", () => {
  it("lists received / sent / all, newest first; empty 'error' lists unwrap to []", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ uid: "a", createdAt: 1 }, { uid: "b", createdAt: 3 }, { uid: "c" }]));
    await expect(fetchMatchRequests("received")).resolves.toEqual([{ uid: "b", createdAt: 3 }, { uid: "a", createdAt: 1 }, { uid: "c" }]);
    expect(apiClient.get).toHaveBeenCalledWith("/match/received", { params: { pageSize: 100 } });
    await fetchMatchRequests("sent");
    expect(apiClient.get).toHaveBeenLastCalledWith("/match/sent", { params: { pageSize: 100 } });
    apiClient.get.mockResolvedValue(errorResponse("No records found", { record: [] }));
    await expect(fetchMatchRequests()).resolves.toEqual([]);
    expect(apiClient.get).toHaveBeenLastCalledWith("/match/matches", { params: { pageSize: 100 } });
  });

  it("rejects an unknown list", async () => {
    await expect(fetchMatchRequests("blocked")).rejects.toThrow("Unknown match list: blocked");
  });
});
