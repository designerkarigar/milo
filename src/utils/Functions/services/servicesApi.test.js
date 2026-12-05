import { createServiceBooking, fetchServiceProviders, normalizeProvider, toApiDate } from "./servicesApi";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("normalizeProvider", () => {
  it("individual walker layout", () => {
    expect(
      normalizeProvider({
        uid: "s1", userName: "u", fullName: " Ravi ", serviceType: "Dog Walker", aboutUs: "Walks", phoneNumber: "99", email: "r@x",
        location: { city: "Pune" }, photos: [{ url: "id.jpg", isIdProof: true }, { url: "me.jpg" }], yearsOfExperience: "3",
        specialSkills: ["Leash", ""], services: "Walks", preferredDogSizes: ["S"], availableDays: ["Mon"], availableTimeSlots: "AM",
        languagesSpoken: ["Hindi"], onSiteAvailable: 1, verified: true, bankAccount: "secret",
      })
    ).toEqual({
      uid: "s1", userName: "u", name: "Ravi", category: "Dog Walker", about: "Walks", phone: "99", email: "r@x", city: "Pune",
      location: { city: "Pune" }, photo: "me.jpg", experienceYears: 3, skills: ["Leash", "Walks"], petSizes: ["S"], days: ["Mon"],
      slots: ["AM"], languages: ["Hindi"], homeService: true, verified: true, summary: undefined,
    });
  });

  it("business layout and defaults", () => {
    const p = normalizeProvider({ uid: "g1", businessName: "Van", businessType: "Grooming Van", profilePhoto: "p.jpg", experienceYears: "x" });
    expect(p).toMatchObject({ name: "Van", category: "Grooming Van", photo: "p.jpg", experienceYears: 0, city: "", location: {}, homeService: false, verified: false, skills: [] });
    expect(normalizeProvider({ uid: "x", ownerName: "O" })).toMatchObject({ name: "O", category: "Pet service", photo: "" });
  });

  it("drops records without uid or name", () => {
    expect(normalizeProvider({ uid: "x" })).toBeNull();
    expect(normalizeProvider({ name: "n" })).toBeNull();
    expect(normalizeProvider(null)).toBeNull();
  });
});

it("fetchServiceProviders lists only listable providers", async () => {
  apiClient.get.mockResolvedValue(okResponse([{ uid: "a", name: "A" }, { uid: "b" }]));
  await expect(fetchServiceProviders()).resolves.toHaveLength(1);
  expect(apiClient.get).toHaveBeenCalledWith("/services", { params: { useQueryFilter: true, pageSize: 200 } });
});

it("toApiDate converts yyyy-mm-dd to dd/mm/yyyy", () => {
  expect(toApiDate("2026-12-03")).toBe("03/12/2026");
  expect(toApiDate("2026-12")).toBe("");
  expect(toApiDate()).toBe("");
});

describe("createServiceBooking", () => {
  const provider = { uid: "s1", name: "Ravi", category: "Dog Walker" };

  it("requires a date and time", async () => {
    await expect(createServiceBooking(provider, { date: "", time: "10:00" })).rejects.toThrow("Choose a date and time.");
    await expect(createServiceBooking(provider, { date: "2026-12-03" })).rejects.toThrow("Choose a date and time.");
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("posts a ₹0 request with trimmed notes", async () => {
    apiClient.post.mockResolvedValue(okResponse({ uid: "b1" }));
    await createServiceBooking(provider, { date: "2026-12-03", time: "10:00", notes: " gate code 1 " });
    expect(apiClient.post).toHaveBeenCalledWith("/bookings/services", expect.objectContaining({
      serviceUID: "s1", bookingDate: "03/12/2026", bookingTime: "10:00", noOfDays: 1, expBillAmount: 0, providerName: "Ravi", serviceCategory: "Dog Walker", notes: "gate code 1",
    }));
    await createServiceBooking(provider, { date: "2026-12-03", time: "10:00", notes: "  " });
    expect(apiClient.post.mock.calls[1][1]).not.toHaveProperty("notes");
  });

  it("surfaces API and HTTP errors", async () => {
    apiClient.post.mockResolvedValueOnce(errorResponse("You cannot book your own service"));
    await expect(createServiceBooking(provider, { date: "2026-12-03", time: "10:00" })).rejects.toThrow("You cannot book your own service");
    apiClient.post.mockRejectedValueOnce(httpError(500, {}, ""));
    await expect(createServiceBooking(provider, { date: "2026-12-03", time: "10:00" })).rejects.toThrow("We couldn't send your booking request.");
  });
});
