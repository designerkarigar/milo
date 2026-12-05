import { AdoptionUnavailableError, fetchAdoptablePets, fetchPetSummary, listAdoptionRequests, requestAdoption, updateAdoptionStatus } from "./adoptionApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, missingRouteError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

it("adoptable pets: others' pets flagged for adoption only", async () => {
  apiClient.get.mockResolvedValue(okResponse([{ uid: "p1", availableForAdoption: true }, { uid: "p2", availableForAdoption: "true" }, { availableForAdoption: true }]));
  await expect(fetchAdoptablePets()).resolves.toEqual([{ uid: "p1", availableForAdoption: true }]);
  expect(apiClient.get).toHaveBeenCalledWith("/pets", { params: { useQueryFilter: true, availableForAdoption: true, pageSize: 200 } });
});

it("request: trimmed message is optional", async () => {
  apiClient.post.mockResolvedValue(okResponse({ uid: "a1" }));
  await requestAdoption("p1", " please ");
  expect(apiClient.post).toHaveBeenCalledWith("/manageAdoption/create", { petId: "p1", message: "please" });
  await requestAdoption("p1", "  ");
  expect(apiClient.post).toHaveBeenLastCalledWith("/manageAdoption/create", { petId: "p1" });
});

it("list: by role, most recently updated first", async () => {
  apiClient.get.mockResolvedValue(okResponse([{ uid: "a", createdAt: 1 }, { uid: "b", updatedAt: 9 }, { uid: "c" }]));
  await expect(listAdoptionRequests()).resolves.toEqual([{ uid: "b", updatedAt: 9 }, { uid: "a", createdAt: 1 }, { uid: "c" }]);
  expect(apiClient.get).toHaveBeenCalledWith("/manageAdoption/list", { params: { role: "requested" } });
  await listAdoptionRequests("received");
  expect(apiClient.get).toHaveBeenLastCalledWith("/manageAdoption/list", { params: { role: "received" } });
});

it("status update sends uid and status as params", async () => {
  apiClient.put.mockResolvedValue(okResponse(null));
  await updateAdoptionStatus("a1", "ACCEPTED");
  expect(apiClient.put).toHaveBeenCalledWith("/manageAdoption/updateStatus", null, { params: { uid: "a1", status: "ACCEPTED" } });
});

it("missing gateway route → AdoptionUnavailableError; other errors keep their message", async () => {
  apiClient.put.mockRejectedValueOnce(missingRouteError());
  const err = await updateAdoptionStatus("a1", "WITHDRAWN").catch((e) => e);
  expect(err).toBeInstanceOf(AdoptionUnavailableError);
  expect(err.name).toBe("AdoptionUnavailableError");
  apiClient.post.mockResolvedValueOnce(errorResponse("Only the owner can decide"));
  await expect(requestAdoption("p1")).rejects.toThrow("Only the owner can decide");
  apiClient.get.mockRejectedValueOnce(httpError(500, {}, ""));
  await expect(listAdoptionRequests()).rejects.toThrow("We couldn't load adoption requests.");
});

it("pet summary: first record or null on error/empty", async () => {
  apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "p 1" }]));
  await expect(fetchPetSummary("p 1")).resolves.toEqual({ uid: "p 1" });
  expect(apiClient.get).toHaveBeenCalledWith("/pets/p%201");
  apiClient.get.mockResolvedValueOnce(okResponse([]));
  await expect(fetchPetSummary("x")).resolves.toBeNull();
  apiClient.get.mockRejectedValueOnce(new Error("x"));
  await expect(fetchPetSummary("x")).resolves.toBeNull();
});
