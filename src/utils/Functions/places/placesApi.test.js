import {
  PLACE_TYPE_LABELS,
  fetchPlaceById,
  fetchPlaces,
  formatOpeningHours,
  labelOf,
  matchesPlaceText,
  mergePlaces,
  placePhoto,
  searchPlaces,
} from "./placesApi";
import { apiClient } from "../Api/apiClient";
import { okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("directory", () => {
  it("sends only set filters; near-me needs both coordinates", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ uid: "p1" }]));
    await expect(fetchPlaces({ placeType: " CAFE ", city: "", petFriendly: true, lat: 18.5, long: 73.8, radius: 5000 })).resolves.toEqual([{ uid: "p1" }]);
    expect(apiClient.get).toHaveBeenCalledWith("/places", { params: { pageNo: 0, pageSize: 24, placeType: "CAFE", petFriendly: true, lat: 18.5, long: 73.8, radius: 5000 } });
    await fetchPlaces({ lat: 18.5, petFriendly: "yes", pageNo: 2, pageSize: 5 });
    expect(apiClient.get).toHaveBeenLastCalledWith("/places", { params: { pageNo: 2, pageSize: 5 } });
    await fetchPlaces();
    expect(apiClient.get).toHaveBeenLastCalledWith("/places", { params: { pageNo: 0, pageSize: 24 } });
  });

  it("by id returns the first record or null", async () => {
    apiClient.get.mockResolvedValueOnce(okResponse([{ uid: "p 1" }]));
    await expect(fetchPlaceById("p 1")).resolves.toEqual({ uid: "p 1" });
    expect(apiClient.get).toHaveBeenCalledWith("/places/p%201");
    apiClient.get.mockResolvedValueOnce(okResponse([]));
    await expect(fetchPlaceById("x")).resolves.toBeNull();
  });
});

describe("search", () => {
  it("needs 2+ characters", async () => {
    await expect(searchPlaces({ query: " a " })).resolves.toEqual([]);
    await expect(searchPlaces()).resolves.toEqual([]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("tags hits, fills location from city/state, drops hits without uid", async () => {
    apiClient.get.mockResolvedValue(okResponse(undefined, { results: [{ uid: "p1", city: "Pune", state: "MH" }, { uid: "p2", location: { city: "Goa" } }, { name: "no uid" }] }));
    await expect(searchPlaces({ query: "cafe", placeType: "CAFE", petPolicy: "", lat: 1, long: 2 })).resolves.toEqual([
      { uid: "p1", city: "Pune", state: "MH", location: { city: "Pune", state: "MH" }, _fromSearch: true },
      { uid: "p2", location: { city: "Goa" }, _fromSearch: true },
    ]);
    expect(apiClient.get).toHaveBeenCalledWith("/userOperations/searchPlaces", { params: { query: "cafe", limit: 50, placeType: "CAFE", lat: 1, long: 2 } });
    apiClient.get.mockResolvedValue(okResponse([{ uid: "r1" }]));
    await expect(searchPlaces({ query: "cafe" })).resolves.toHaveLength(1);
    apiClient.get.mockResolvedValue({ data: null });
    await expect(searchPlaces({ query: "cafe" })).resolves.toEqual([]);
  });

  it("merge: directory rows first, then unseen hits; rows without uid dropped", () => {
    expect(mergePlaces([{ uid: "a" }, { uid: "b" }, {}], [{ uid: "b", _fromSearch: true }, { uid: "c" }])).toEqual([{ uid: "a" }, { uid: "b" }, { uid: "c" }]);
    expect(mergePlaces()).toEqual([]);
  });

  it("client text match over name, type label and location; search hits always match", () => {
    const place = { name: "Bark Cafe", placeType: "CAFE", location: { city: "Pune" } };
    expect(matchesPlaceText(place, "café")).toBe(true);
    expect(matchesPlaceText(place, "PUNE")).toBe(true);
    expect(matchesPlaceText(place, "goa")).toBe(false);
    expect(matchesPlaceText(place, " ")).toBe(true);
    expect(matchesPlaceText({ _fromSearch: true }, "anything")).toBe(true);
  });
});

describe("display helpers", () => {
  it("labels known enum keys, else echoes the key", () => {
    expect(labelOf(PLACE_TYPE_LABELS, "cafe")).toBe("Café");
    expect(labelOf(PLACE_TYPE_LABELS, "SPA")).toBe("SPA");
    expect(labelOf(PLACE_TYPE_LABELS, null)).toBe("");
  });

  it("opening hours from a string, list or day map", () => {
    expect(formatOpeningHours("9–6")).toBe("9–6");
    expect(formatOpeningHours(["Mon 9-5", "", "Tue 9-5"])).toBe("Mon 9-5, Tue 9-5");
    expect(formatOpeningHours({ Mon: "9-5", Tue: "closed" })).toBe("Mon: 9-5, Tue: closed");
    expect(formatOpeningHours(null)).toBe("");
    expect(formatOpeningHours(42)).toBe("");
  });

  it("photo from profilePhoto (string or object), else the first usable photo", () => {
    expect(placePhoto({ profilePhoto: "p.jpg" })).toBe("p.jpg");
    expect(placePhoto({ profilePhoto: { url: "o.jpg" } })).toBe("o.jpg");
    expect(placePhoto({ photos: [{}, "s.jpg"] })).toBe("s.jpg");
    expect(placePhoto({ photos: [{ url: "u.jpg" }] })).toBe("u.jpg");
    expect(placePhoto({})).toBe("");
    expect(placePhoto(null)).toBe("");
  });
});
