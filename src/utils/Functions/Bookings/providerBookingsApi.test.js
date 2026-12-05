import { BOOKING_BUCKETS, PROVIDER_ACTIONS, bucketOf, fetchListingBookings, fetchProviderSummary } from "./providerBookingsApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { fetchMyListings, listingName } from "../Listings/listingsApi";
import { errorResponse, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));
jest.mock("../Listings/listingsApi", () => ({ fetchMyListings: jest.fn(), listingName: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem("username", "me");
});

it("buckets every status; unknown is pending", () => {
  expect(bucketOf("CREATED")).toBe("pending");
  expect(bucketOf("APPROVED")).toBe("confirmed");
  expect(bucketOf("IN_PROGRESS")).toBe("inProgress");
  expect(bucketOf("COMPLETED")).toBe("completed");
  expect(bucketOf("NO_SHOW")).toBe("cancelled");
  expect(bucketOf("???")).toBe("pending");
  expect(BOOKING_BUCKETS).toHaveLength(5);
});

it("provider actions never move a booking back to CREATED and finished bookings have none", () => {
  Object.values(PROVIDER_ACTIONS).flat().forEach((a) => expect(a.status).not.toBe("CREATED"));
  expect(PROVIDER_ACTIONS.COMPLETED).toBeUndefined();
  expect(PROVIDER_ACTIONS.CANCELED).toBeUndefined();
});

describe("fetchProviderSummary", () => {
  it("uses providerSummary when the backend has it", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ serviceUID: "v1" }]));
    await expect(fetchProviderSummary()).resolves.toEqual({ listings: [{ serviceUID: "v1" }], legacy: false });
    expect(apiClient.get).toHaveBeenCalledWith("/manageBookings/providerSummary");
    apiClient.get.mockResolvedValueOnce(okResponse(null));
    await expect(fetchProviderSummary()).resolves.toEqual({ listings: [], legacy: false });
    expect(fetchMyListings).not.toHaveBeenCalled();
  });

  it("other errors throw", async () => {
    apiClient.get.mockResolvedValueOnce(errorResponse("Not authorized"));
    await expect(fetchProviderSummary()).rejects.toThrow("Not authorized");
    apiClient.get.mockResolvedValueOnce(errorResponse(""));
    await expect(fetchProviderSummary()).rejects.toThrow("We couldn't load your services.");
  });

  it("legacy fallback: bookable listings with counts from bookings received by me", async () => {
    apiClient.get.mockResolvedValue(errorResponse("Unsupported operation"));
    listingName.mockImplementation((type, r) => `${type}:${r.uid}`);
    fetchMyListings.mockResolvedValue([
      { type: "vets", record: { uid: "v1", verified: true } },
      { type: "market", record: { uid: "m1" } },
      { type: "services", record: { uid: "s1" } },
    ]);
    fetchEntireCollection.mockResolvedValue([
      { uid: "b1", serviceUID: "v1", serviceOwner: "me", bookingStatus: "CREATED" },
      { uid: "b2", serviceUID: "v1", serviceOwner: "me", bookingStatus: "COMPLETED" },
      { uid: "b3", serviceUID: "v1", serviceOwner: "someone", bookingStatus: "CREATED" },
      { uid: "b4", serviceUID: "v1", bookingStatus: "CREATED" },
      null,
    ]);
    const summary = await fetchProviderSummary();
    expect(fetchEntireCollection.mock.calls[0][0]).toBe("/bookings");
    expect(fetchEntireCollection.mock.calls[0][1].keyOf({ uid: "k" })).toBe("k");
    expect(summary.legacy).toBe(true);
    expect(summary.bookings.map((b) => b.uid)).toEqual(["b1", "b2"]);
    expect(summary.listings).toEqual([
      { serviceType: "vets", serviceUID: "v1", name: "vets:v1", verified: true, counts: { total: 2, pending: 1, confirmed: 0, inProgress: 0, completed: 1, cancelled: 0 } },
      { serviceType: "services", serviceUID: "s1", name: "services:s1", verified: false, counts: { total: 0, pending: 0, confirmed: 0, inProgress: 0, completed: 0, cancelled: 0 } },
    ]);
  });
});

describe("fetchListingBookings", () => {
  it("legacy: filters the fallback data, newest first", async () => {
    const legacy = [{ serviceUID: "v1", crdt: 1 }, { serviceUID: "v2", crdt: 9 }, { serviceUID: "v1", crdt: 5 }, { serviceUID: "v1" }];
    await expect(fetchListingBookings({ serviceUID: "v1" }, legacy)).resolves.toEqual([{ serviceUID: "v1", crdt: 5 }, { serviceUID: "v1", crdt: 1 }, { serviceUID: "v1" }]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("calls providerBookings; errors throw", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "b1" }]));
    await expect(fetchListingBookings({ serviceType: "vets", serviceUID: "v1" })).resolves.toEqual([{ uid: "b1" }]);
    expect(apiClient.get).toHaveBeenCalledWith("/manageBookings/providerBookings", { params: { serviceType: "vets", serviceUID: "v1", pageSize: 100 } });
    apiClient.get.mockResolvedValueOnce(okResponse({}));
    await expect(fetchListingBookings({ serviceType: "vets", serviceUID: "v1" })).resolves.toEqual([]);
    apiClient.get.mockResolvedValueOnce(errorResponse("Not your listing"));
    await expect(fetchListingBookings({ serviceType: "vets", serviceUID: "v1" })).rejects.toThrow("Not your listing");
    apiClient.get.mockResolvedValueOnce(errorResponse(""));
    await expect(fetchListingBookings({ serviceType: "vets", serviceUID: "v1" })).rejects.toThrow("We couldn't load bookings.");
  });
});
