import {
  ADOPTION_ADMIN_ACTIONS,
  CLAIM_CLOSABLE,
  LF_STATUSES,
  REPORT_CLOSABLE,
  closeClaim,
  closeReport,
  countBy,
  isStatusIn,
  loadAdoptionListings,
  loadAdoptionRequests,
  loadClaims,
  loadLostFoundReports,
  loadSightings,
  removeLostFoundReport,
  removeSighting,
  setAdoptionStatus,
  takeDownAdoptionListing,
} from "./oversightApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { closeLostFoundReport, deleteLostFoundReport } from "../LostFound/lostAndFoundApi";
import { closeClaimAsAdmin, fetchAllClaimsAsAdmin } from "../LostFound/lostFoundMatchRequestApi";
import { AdoptionUnavailableError, fetchAdoptablePets, listAdoptionRequests, updateAdoptionStatus } from "../Adoption/adoptionApi";

jest.mock("../Api/apiClient", () => require("../../../Panel/pages/PetServices/testing/mocks").apiClientMock());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../LostFound/lostAndFoundApi", () => ({ deleteLostFoundReport: jest.fn(), closeLostFoundReport: jest.fn() }));
jest.mock("../LostFound/lostFoundMatchRequestApi", () => ({ fetchAllClaimsAsAdmin: jest.fn(), closeClaimAsAdmin: jest.fn() }));
jest.mock("../Adoption/adoptionApi", () => {
  class AdoptionUnavailableError extends Error {}
  return { AdoptionUnavailableError, listAdoptionRequests: jest.fn(), updateAdoptionStatus: jest.fn(), fetchAdoptablePets: jest.fn() };
});

beforeEach(() => jest.clearAllMocks());

it("lost & found reports: uid only, newest by reportedAt then crdt", async () => {
  fetchEntireCollection.mockResolvedValue([{ uid: "a", reportedAt: 1 }, { uid: "b", crdt: 5 }, { name: "x" }, null]);
  await expect(loadLostFoundReports()).resolves.toEqual({ rows: [{ uid: "b", crdt: 5 }, { uid: "a", reportedAt: 1 }] });
  expect(fetchEntireCollection).toHaveBeenCalledWith("/lostAndFound");
  expect(LF_STATUSES).toContain("REUNITED");
});

it("claims: newest by createdAt, nulls dropped", async () => {
  fetchAllClaimsAsAdmin.mockResolvedValue([{ id: 1, createdAt: 1 }, null, { id: 2, createdAt: 3 }]);
  await expect(loadClaims()).resolves.toEqual({ rows: [{ id: 2, createdAt: 3 }, { id: 1, createdAt: 1 }] });
});

describe("adoption requests", () => {
  it("lists every request (scope all)", async () => {
    listAdoptionRequests.mockResolvedValue([{ uid: "ad1" }]);
    await expect(loadAdoptionRequests()).resolves.toEqual({ rows: [{ uid: "ad1" }] });
    expect(listAdoptionRequests).toHaveBeenCalledWith("all");
  });

  it("a missing route is 'unavailable'; other errors propagate", async () => {
    listAdoptionRequests.mockRejectedValueOnce(new AdoptionUnavailableError("x"));
    await expect(loadAdoptionRequests()).resolves.toMatchObject({ rows: [], unavailable: expect.stringContaining("/manageAdoption") });
    listAdoptionRequests.mockRejectedValueOnce(new Error("boom"));
    await expect(loadAdoptionRequests()).rejects.toThrow("boom");
  });
});

it("removeLostFoundReport delegates to the L&F delete", async () => {
  deleteLostFoundReport.mockResolvedValue("ok");
  await expect(removeLostFoundReport("l1")).resolves.toBe("ok");
  expect(deleteLostFoundReport).toHaveBeenCalledWith("l1");
});

describe("sightings", () => {
  it("lists every sighting through /crud, newest by seenAt then crdt", async () => {
    fetchEntireCollection.mockResolvedValue([{ uid: "s1", seenAt: 2 }, { uid: "s2", crdt: 9 }, {}]);
    await expect(loadSightings()).resolves.toEqual({ rows: [{ uid: "s2", crdt: 9 }, { uid: "s1", seenAt: 2 }] });
    expect(fetchEntireCollection).toHaveBeenCalledWith("/crud/sightings");
  });

  it("deletes by uid (encoded) and turns failures into a readable message", async () => {
    apiClient.delete.mockResolvedValueOnce({ data: { status: "ok" } });
    await expect(removeSighting("a/b")).resolves.toBeUndefined();
    expect(apiClient.delete).toHaveBeenCalledWith("/crud/sightings/a%2Fb");
    apiClient.delete.mockRejectedValueOnce({ response: { data: { message: "Not allowed" } } });
    await expect(removeSighting("s1")).rejects.toThrow("Not allowed");
    apiClient.delete.mockRejectedValueOnce({});
    await expect(removeSighting("s1")).rejects.toThrow("We couldn't delete this sighting.");
  });
});

describe("adoption listings", () => {
  it("lists adoptable pets, newest change first", async () => {
    fetchAdoptablePets.mockResolvedValue([{ uid: "p1", upddt: 1 }, { uid: "p2", upddt: 5 }]);
    await expect(loadAdoptionListings()).resolves.toEqual({ rows: [{ uid: "p2", upddt: 5 }, { uid: "p1", upddt: 1 }] });
  });

  it("take-down: admin route with petId + reason; returns how many requests were closed", async () => {
    apiClient.put.mockResolvedValueOnce({ data: { status: "ok", record: { petId: "p1", closedRequests: 2 } } });
    await expect(takeDownAdoptionListing("p1", "Fake")).resolves.toEqual({ closedRequests: 2 });
    expect(apiClient.put).toHaveBeenCalledWith("/manageAdoption/takeDownListing", null, { params: { petId: "p1", reason: "Fake" } });
  });

  it("take-down: refusals (incl. an old Lambda's 'Unsupported operation') and network errors surface a readable message", async () => {
    apiClient.put.mockResolvedValueOnce({ data: { status: "error", message: "This pet isn't listed for adoption." } });
    await expect(takeDownAdoptionListing("p1", "Fake")).rejects.toThrow("This pet isn't listed for adoption.");
    apiClient.put.mockResolvedValueOnce({ data: { status: "error", message: "Unsupported operation performed." } });
    await expect(takeDownAdoptionListing("p1", "Fake")).rejects.toThrow("Unsupported operation performed.");
    apiClient.put.mockRejectedValueOnce({});
    await expect(takeDownAdoptionListing("p1", "Fake")).rejects.toThrow("We couldn't take this listing down.");
  });
});

describe("Trust & Safety actions", () => {
  it("delegate to the entity APIs", async () => {
    closeLostFoundReport.mockResolvedValue("closed");
    closeClaimAsAdmin.mockResolvedValue({ _id: "c1" });
    updateAdoptionStatus.mockResolvedValue("moved");
    await expect(closeReport("l1")).resolves.toBe("closed");
    await expect(closeClaim("c1", "Fake")).resolves.toEqual({ _id: "c1" });
    await expect(setAdoptionStatus("a1", "REJECTED")).resolves.toBe("moved");
    expect(closeLostFoundReport).toHaveBeenCalledWith("l1");
    expect(closeClaimAsAdmin).toHaveBeenCalledWith("c1", "Fake");
    expect(updateAdoptionStatus).toHaveBeenCalledWith("a1", "REJECTED");
  });

  it("only open entities are actionable (case-insensitive)", () => {
    expect(isStatusIn({ status: "lost" }, REPORT_CLOSABLE)).toBe(true);
    expect(isStatusIn({ status: "REUNITED" }, REPORT_CLOSABLE)).toBe(false);
    expect(isStatusIn({ status: "accepted" }, CLAIM_CLOSABLE)).toBe(true);
    expect(isStatusIn({ status: "CANCELLED" }, CLAIM_CLOSABLE)).toBe(false);
    expect(isStatusIn(null, CLAIM_CLOSABLE)).toBe(false);
    expect(Object.keys(ADOPTION_ADMIN_ACTIONS)).toEqual(["PENDING", "ACCEPTED"]);
    expect(ADOPTION_ADMIN_ACTIONS.PENDING.status).toBe("REJECTED");
    expect(ADOPTION_ADMIN_ACTIONS.ACCEPTED.status).toBe("WITHDRAWN");
  });
});

it("countBy upper-cases values and buckets missing ones as —", () => {
  expect(countBy([{ status: "lost" }, { status: "LOST" }, { status: "found" }, {}, null], "status")).toEqual({ LOST: 2, FOUND: 1, "—": 2 });
  expect(countBy(undefined, "status")).toEqual({});
});
