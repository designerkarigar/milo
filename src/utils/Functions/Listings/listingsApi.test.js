import {
  LISTING_TYPES,
  buildListingPayload,
  createListing,
  deleteListing,
  fetchMyListings,
  googlePlaceDetails,
  listingName,
  listingStatus,
  listingToForm,
  optionLabel,
  optionValue,
  searchGooglePlaces,
  to12h,
  to24h,
  updateListing,
  validateListing,
} from "./listingsApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("time conversion", () => {
  it("24h ⇄ stored 12h text", () => {
    expect(to12h("09:05")).toBe("09:05 AM");
    expect(to12h("00:30")).toBe("12:30 AM");
    expect(to12h("12:00")).toBe("12:00 PM");
    expect(to12h("18:45")).toBe("06:45 PM");
    expect(to12h("")).toBe("");
    expect(to24h("06:45 PM")).toBe("18:45");
    expect(to24h("12:15 am")).toBe("00:15");
    expect(to24h("12:15 PM")).toBe("12:15");
    expect(to24h("7:00")).toBe("07:00");
    expect(to24h("noon")).toBe("");
  });

  it("option helpers accept strings or { value, label }", () => {
    expect(optionValue("A")).toBe("A");
    expect(optionValue({ value: "v", label: "L" })).toBe("v");
    expect(optionLabel("A")).toBe("A");
    expect(optionLabel({ value: "v", label: "L" })).toBe("L");
  });
});

describe("listingToForm", () => {
  it("maps each field type from the stored record", () => {
    const form = listingToForm("vets", {
      name: "Dr A", services: ["Vaccination", "Surgery"], daysOfOperation: ["Monday"], consultationFee: 500,
      availableHours: [{ from: "09:00 AM", to: "06:00 PM" }, null], location: { city: "Pune" }, googlePlaceId: "ChIJ1",
      photos: [{ url: "p1" }, { url: "id", isIdProof: true }, {}], profilePhoto: "cover",
    });
    expect(form).toMatchObject({
      name: "Dr A", services: "Vaccination, Surgery", daysOfOperation: ["Monday"], consultationFee: "500",
      availableHours: [{ from: "09:00", to: "18:00" }], location: { city: "Pune" }, googlePlaceId: "ChIJ1",
      photos: [{ url: "cover" }, { url: "p1" }], email: "",
    });
  });

  it("bool, multi, dotted keys and multi-line Google hours", () => {
    expect(listingToForm("services", { providesHomeService: "true" }).providesHomeService).toBe(true);
    expect(listingToForm("market", { storeType: ["ONLINE"] }).storeType).toEqual(["ONLINE"]);
    const place = listingToForm("places", { contact: { phone: "999" }, openingHours: ["Mon 9-5", "", "Tue 9-5"], profilePhoto: { url: "c" }, photos: [{ url: "c" }] });
    expect(place).toMatchObject({ "contact.phone": "999", openingHours: "Mon 9-5\nTue 9-5", photos: [{ url: "c" }] });
    expect(listingToForm("creches").crecheName).toBe("");
  });
});

describe("validateListing", () => {
  it("requires the required fields and a city", () => {
    expect(validateListing("vets", { location: {} })).toEqual({ name: "Required.", mobile: "Required.", city: "City is required." });
  });

  it("checks email, phone, number and hours formats", () => {
    const errors = validateListing("creches", {
      crecheName: "C", mobile: "12-34", email: "bad", capacity: "ten", availableHours: [{ from: "09:00", to: "" }], location: { city: "Pune" },
    });
    expect(errors).toEqual({ mobile: "Enter a valid phone number.", email: "Enter a valid email.", capacity: "Enter a number.", availableHours: "Set both times for each slot." });
    expect(validateListing("creches", { crecheName: "C", mobile: "9876543210", capacity: "", location: { city: "Pune" } })).toEqual({});
  });
});

describe("buildListingPayload", () => {
  it("sends only configured fields, converted to the stored shapes", () => {
    const body = buildListingPayload("vets", {
      name: " Dr A ", services: "Vaccination, , Surgery", daysOfOperation: ["Monday", "Funday"],
      availableHours: [{ from: "09:00", to: "18:00" }, { from: "", to: "10:00" }], verified: true, userName: "mallory",
      location: { city: "Pune", lat: "18.5", long: "73.8" }, photos: [{ url: "a" }, { url: "b" }], googlePlaceId: "ChIJ1",
    });
    expect(body).toMatchObject({
      name: "Dr A", services: ["Vaccination", "Surgery"], daysOfOperation: ["Monday"],
      availableHours: [{ from: "09:00 AM", to: "06:00 PM" }], location: { city: "Pune", lat: 18.5, long: 73.8 },
      photos: [{ url: "a", isProfile: true }, { url: "b", isProfile: false }],
    });
    expect(body).not.toHaveProperty("verified");
    expect(body).not.toHaveProperty("userName");
    expect(body).not.toHaveProperty("googlePlaceId"); // only on create
  });

  it("googlePlaceId only when creating; edit-only fields never on create", () => {
    expect(buildListingPayload("places", { name: "P", status: "DRAFT", googlePlaceId: "g" }, { creating: true })).toMatchObject({ googlePlaceId: "g" });
    expect(buildListingPayload("places", { name: "P", status: "DRAFT" }, { creating: true })).not.toHaveProperty("status");
    expect(buildListingPayload("places", { name: "P", status: "DRAFT" })).toMatchObject({ status: "DRAFT" });
  });

  it("selects and multis keep only known options; numbers/bools typed; NGO mirrors its name", () => {
    expect(buildListingPayload("services", { serviceType: "Astrologer", experienceYears: " 4 ", providesHomeService: "" }))
      .toMatchObject({ experienceYears: 4, providesHomeService: false });
    expect(buildListingPayload("services", { serviceType: "Astrologer" })).not.toHaveProperty("serviceType");
    expect(buildListingPayload("services", { serviceType: "Dog Walker" }).serviceType).toBe("Dog Walker");
    expect(buildListingPayload("market", { storeType: ["ONLINE", "BARTER"] }).storeType).toEqual(["ONLINE"]);
    expect(buildListingPayload("market", { storeType: "ONLINE" }).storeType).toEqual([]);
    expect(buildListingPayload("ngo", { organizationName: " Paws " })).toMatchObject({ organizationName: "Paws", name: "Paws" });
    expect(buildListingPayload("places", { "contact.phone": "999" }).contact).toEqual({ phone: "999", email: "" });
  });
});

describe("writes", () => {
  it("create posts to /{type}, or managePlaces/create for places", async () => {
    apiClient.post.mockResolvedValue(okResponse([{ uid: "v1" }]));
    await expect(createListing("vets", { name: "A", location: {} })).resolves.toEqual({ uid: "v1" });
    expect(apiClient.post.mock.calls[0][0]).toBe("/vets");
    await createListing("places", { name: "P" });
    expect(apiClient.post.mock.calls[1][0]).toBe("/managePlaces/create");
  });

  it("update/delete use the by-id route (market via /crud), or managePlaces for places", async () => {
    apiClient.put.mockResolvedValue(okResponse({ uid: "x" }));
    apiClient.delete.mockResolvedValue(okResponse(null));
    await updateListing("vets", "v/1", { name: "A" });
    expect(apiClient.put.mock.calls[0][0]).toBe("/vets/v%2F1");
    await updateListing("market", "m1", { name: "M" });
    expect(apiClient.put.mock.calls[1][0]).toBe("/crud/market/m1");
    await updateListing("places", "p1", { name: "P" });
    expect(apiClient.put.mock.calls[2]).toEqual(["/managePlaces/update", expect.objectContaining({ uid: "p1", name: "P" })]);
    await deleteListing("creches", "c1");
    expect(apiClient.delete.mock.calls[0][0]).toBe("/creches/c1");
    await deleteListing("places", "p1");
    expect(apiClient.delete.mock.calls[1]).toEqual(["/managePlaces/delete", { params: { uid: "p1" } }]);
  });

  it("errors surface the server message or a friendly fallback", async () => {
    apiClient.post.mockResolvedValue(errorResponse("Duplicate googlePlaceId"));
    await expect(createListing("vets", {})).rejects.toThrow("Duplicate googlePlaceId");
    apiClient.put.mockRejectedValue(httpError(500, {}, ""));
    await expect(updateListing("vets", "v1", {})).rejects.toThrow("We couldn't save your listing.");
    apiClient.delete.mockResolvedValue(errorResponse(""));
    await expect(deleteListing("vets", "v1")).rejects.toThrow("We couldn't remove your listing.");
  });
});

describe("fetchMyListings", () => {
  it("collects every type, skips removed/uid-less rows and failed types, newest first", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url === "/vets") return Promise.resolve(okResponse([{ uid: "v1", upddt: 10 }, { uid: "v2", removed: true }, { name: "no uid" }]));
      if (url === "/managePlaces/list") return Promise.resolve(okResponse([{ uid: "p1", crdt: 30 }]));
      if (url === "/market") return Promise.reject(new Error("down"));
      if (url === "/ngo") return Promise.resolve(okResponse({ uid: "n1", createdAt: 20 }));
      return Promise.resolve(okResponse([]));
    });
    const rows = await fetchMyListings();
    expect(rows.map((r) => `${r.type}:${r.record.uid}`)).toEqual(["places:p1", "ngo:n1", "vets:v1"]);
    expect(apiClient.get).toHaveBeenCalledWith("/vets", { params: { pageSize: 100 } });
    expect(apiClient.get).toHaveBeenCalledWith("/managePlaces/list", { params: {} });
    expect(apiClient.get).toHaveBeenCalledTimes(Object.keys(LISTING_TYPES).length);
  });
});

describe("names and status", () => {
  it("name from the type's name field, then name, then a placeholder", () => {
    expect(listingName("creches", { crecheName: "Paws" })).toBe("Paws");
    expect(listingName("creches", { name: "N" })).toBe("N");
    expect(listingName("vets", null)).toBe("Untitled listing");
  });

  it("places approve by status; the rest by verified", () => {
    expect(listingStatus("places", { status: "PUBLISHED" })).toEqual({ text: "✓ Published", approved: true });
    expect(listingStatus("places", { status: "ARCHIVED" })).toEqual({ text: "ARCHIVED", approved: false });
    expect(listingStatus("places", {})).toEqual({ text: "Awaiting review", approved: false });
    expect(listingStatus("vets", { verified: true })).toEqual({ text: "✓ Verified", approved: true });
    expect(listingStatus("vets", {})).toEqual({ text: "Awaiting verification", approved: false });
  });
});

describe("Google Maps prefill", () => {
  it("search sends the trimmed query, type, limit and optional coordinates", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ googlePlaceId: "g1" }], { attribution: "Google" }));
    await expect(searchGooglePlaces(" vet pune ", "vets", { lat: 18.5, long: 73.8 })).resolves.toEqual({ places: [{ googlePlaceId: "g1" }], attribution: "Google" });
    expect(apiClient.get).toHaveBeenCalledWith("/userOperations/searchGooglePlaces", { params: { query: "vet pune", entityType: "vets", limit: 8, lat: 18.5, long: 73.8 } });
    apiClient.get.mockResolvedValue(okResponse(null));
    await expect(searchGooglePlaces("x", "vets")).resolves.toEqual({ places: [], attribution: "" });
  });

  it("search and details surface server errors (e.g. the per-user rate limit)", async () => {
    apiClient.get.mockResolvedValue(errorResponse("Too many place searches. Please try again after 12 minute(s)."));
    await expect(searchGooglePlaces("vet", "vets")).rejects.toThrow(/Too many place searches/);
    await expect(googlePlaceDetails("g1", "vets")).rejects.toThrow(/Too many place searches/);
    apiClient.get.mockResolvedValue(errorResponse(""));
    await expect(searchGooglePlaces("vet", "vets")).rejects.toThrow("Google search failed.");
    await expect(googlePlaceDetails("g1", "vets")).rejects.toThrow("Couldn't load that place.");
  });

  it("details returns the record (or an empty object)", async () => {
    apiClient.get.mockResolvedValue(okResponse({ draft: { name: "A" }, canCreate: true }));
    await expect(googlePlaceDetails("g1", "vets")).resolves.toEqual({ draft: { name: "A" }, canCreate: true });
    apiClient.get.mockResolvedValue({ data: null });
    await expect(googlePlaceDetails("g1", "vets")).resolves.toEqual({});
  });
});
