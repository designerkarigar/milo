import { LF_STATUSES, countBy, loadAdoptionRequests, loadClaims, loadLostFoundReports, removeLostFoundReport } from "./oversightApi";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { deleteLostFoundReport } from "../LostFound/lostAndFoundApi";
import { fetchAllClaimsAsAdmin } from "../LostFound/lostFoundMatchRequestApi";
import { AdoptionUnavailableError, listAdoptionRequests } from "../Adoption/adoptionApi";

jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../LostFound/lostAndFoundApi", () => ({ deleteLostFoundReport: jest.fn() }));
jest.mock("../LostFound/lostFoundMatchRequestApi", () => ({ fetchAllClaimsAsAdmin: jest.fn() }));
jest.mock("../Adoption/adoptionApi", () => {
  class AdoptionUnavailableError extends Error {}
  return { AdoptionUnavailableError, listAdoptionRequests: jest.fn() };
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

it("countBy upper-cases values and buckets missing ones as —", () => {
  expect(countBy([{ status: "lost" }, { status: "LOST" }, { status: "found" }, {}, null], "status")).toEqual({ LOST: 2, FOUND: 1, "—": 2 });
  expect(countBy(undefined, "status")).toEqual({});
});
