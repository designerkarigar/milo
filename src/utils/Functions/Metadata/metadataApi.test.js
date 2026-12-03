import {
  addFavourite,
  deleteMyMetadata,
  fetchListing,
  fetchListingReviews,
  fetchMyFavourites,
  fetchMyMetadata,
  isMyFavourite,
  removeFavourite,
  saveMyReview,
  summarizeRatings,
} from "./metadataApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("reviews", () => {
  it("needs a listing reference", async () => {
    await expect(fetchMyMetadata("reviews", "vets", "")).rejects.toThrow("Missing listing reference");
  });

  it("merges everyone's and my reviews, one per user (latest wins), newest first", async () => {
    apiClient.get
      .mockResolvedValueOnce(okResponse([{ userName: "bob", rating: 4, crdt: 2 }, { userName: "me", rating: 2, crdt: 1 }, { rating: 5 }]))
      .mockResolvedValueOnce(okResponse([{ userName: "me", rating: 5, upddt: 9 }]));
    await expect(fetchListingReviews("vets", "v 1")).resolves.toEqual([{ userName: "me", rating: 5, upddt: 9 }, { userName: "bob", rating: 4, crdt: 2 }]);
    expect(apiClient.get.mock.calls[0]).toEqual(["/reviews/vets/v%201", { params: { useQueryFilter: true, pageSize: 100 } }]);
  });

  it("my reviews failing still shows everyone else's", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ userName: "bob", time: 1 }])).mockRejectedValueOnce(new Error("x"));
    await expect(fetchListingReviews("vets", "v1")).resolves.toEqual([{ userName: "bob", time: 1 }]);
  });

  it("average of valid 1–5 ratings, to one decimal", () => {
    expect(summarizeRatings([{ rating: 5 }, { rating: "4" }, { rating: 4 }, { rating: 9 }, { rating: "x" }, null])).toEqual({ average: 4.3, count: 3 });
    expect(summarizeRatings([])).toEqual({ average: 0, count: 0 });
    expect(summarizeRatings()).toEqual({ average: 0, count: 0 });
  });

  it("save: 1–5 stars required; POST new, PUT existing; server errors surface", async () => {
    await expect(saveMyReview("vets", "v1", { rating: 0 })).rejects.toThrow("Choose a rating from 1 to 5 stars.");
    await expect(saveMyReview("vets", "v1", { rating: "abc" })).rejects.toThrow("Choose a rating");
    apiClient.post.mockResolvedValue(okResponse(null));
    apiClient.put.mockResolvedValue(okResponse(null));
    await saveMyReview("vets", "v1", { rating: 4.6, review: " great " });
    expect(apiClient.post).toHaveBeenCalledWith("/reviews/vets/v1", { rating: 5, review: "great" });
    await saveMyReview("vets", "v1", { rating: 3 }, { exists: true });
    expect(apiClient.put).toHaveBeenCalledWith("/reviews/vets/v1", { rating: 3, review: "" });
    apiClient.post.mockResolvedValue(errorResponse("You cannot review your own listing"));
    await expect(saveMyReview("vets", "v1", { rating: 3 })).rejects.toThrow("You cannot review your own listing");
  });
});

describe("delete my metadata", () => {
  it("deletes until none is left (legacy duplicates), counting removals", async () => {
    apiClient.get
      .mockResolvedValueOnce(okResponse([{ a: 1 }, { a: 2 }]))
      .mockResolvedValueOnce(okResponse([{ a: 2 }]))
      .mockResolvedValueOnce(okResponse([]));
    apiClient.delete.mockResolvedValue(okResponse(null));
    await expect(deleteMyMetadata("reviews", "vets", "v1")).resolves.toBe(2);
    expect(apiClient.delete).toHaveBeenCalledTimes(2);
  });

  it("stops after 10 attempts and reports delete failures", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ a: 1 }]));
    apiClient.delete.mockResolvedValue(okResponse(null));
    await expect(deleteMyMetadata("reviews", "vets", "v1")).resolves.toBe(10);
    apiClient.delete.mockResolvedValue(errorResponse(""));
    await expect(removeFavourite("vets", "v1")).rejects.toThrow("We couldn't remove this.");
  });
});

describe("favourites", () => {
  it("isMyFavourite / addFavourite ('already exists' is fine)", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ serviceUID: "v1" }]));
    await expect(isMyFavourite("vets", "v1")).resolves.toBe(true);
    apiClient.get.mockResolvedValue(okResponse([]));
    await expect(isMyFavourite("vets", "v1")).resolves.toBe(false);
    apiClient.post.mockResolvedValue(errorResponse("exists", { recordAlreadyExists: true }));
    await expect(addFavourite("vets", "v1")).resolves.toBeUndefined();
    apiClient.post.mockResolvedValue(errorResponse("nope"));
    await expect(addFavourite("vets", "v1")).rejects.toThrow("nope");
    apiClient.post.mockRejectedValue(httpError(500, {}, ""));
    await expect(addFavourite("vets", "v1")).rejects.toThrow("We couldn't save this favourite.");
  });

  it("all my favourites across types, deduped by listing, newest first; failing types skipped", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url === "/favourites/vets") return Promise.resolve(okResponse([{ serviceType: "vets", serviceUID: "v1", crdt: 1 }, { serviceType: "vets", serviceUID: "v1", crdt: 5 }, { serviceUID: "x" }]));
      if (url === "/favourites/places") return Promise.resolve(okResponse([{ serviceType: "places", serviceUID: "p1", crdt: 3 }]));
      return Promise.reject(new Error("down"));
    });
    await expect(fetchMyFavourites()).resolves.toEqual([
      { serviceType: "vets", serviceUID: "v1", crdt: 5 },
      { serviceType: "places", serviceUID: "p1", crdt: 3 },
    ]);
  });

  it("fetchListing returns the record or null when gone", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "v1" }]));
    await expect(fetchListing("vets", "v1")).resolves.toEqual({ uid: "v1" });
    expect(apiClient.get).toHaveBeenCalledWith("/vets/v1");
    apiClient.get.mockResolvedValueOnce(okResponse([]));
    await expect(fetchListing("vets", "v1")).resolves.toBeNull();
    apiClient.get.mockRejectedValueOnce(new Error("404"));
    await expect(fetchListing("vets", "v1")).resolves.toBeNull();
  });
});
