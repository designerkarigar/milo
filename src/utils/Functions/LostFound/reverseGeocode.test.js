import { reverseGeocodeFromCoords } from "./reverseGeocode";

const json = (body, ok = true, status = 200) => Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  delete global.fetch;
});

it("rejects invalid coordinates without calling out", async () => {
  await expect(reverseGeocodeFromCoords("x", 1)).rejects.toThrow("Invalid coordinates");
  expect(global.fetch).not.toHaveBeenCalled();
});

describe("Nominatim (primary)", () => {
  it("uses road line, city/state/zip/country", async () => {
    global.fetch.mockReturnValueOnce(json({ address: { house_number: "12", road: "MG Road", town: "Lonavala", region: "MH", postcode: "410401", country: "India" } }));
    await expect(reverseGeocodeFromCoords("18.7", "73.4")).resolves.toEqual({ address: "12 MG Road", city: "Lonavala", state: "MH", zip: "410401", country: "India" });
    expect(global.fetch.mock.calls[0][0]).toContain("nominatim.openstreetmap.org/reverse?format=jsonv2&lat=18.7&lon=73.4");
  });

  it("address falls back to area+city, area, city, then display name", async () => {
    global.fetch.mockReturnValueOnce(json({ address: { suburb: "Baner", city: "Pune" } }));
    expect((await reverseGeocodeFromCoords(1, 2)).address).toBe("Baner, Pune");
    global.fetch.mockReturnValueOnce(json({ address: { neighbourhood: "Old Town", state: "Goa" } }));
    expect((await reverseGeocodeFromCoords(1, 2)).address).toBe("Old Town");
    global.fetch.mockReturnValueOnce(json({ address: { village: "Kasar" } }));
    await expect(reverseGeocodeFromCoords(1, 2)).resolves.toMatchObject({ address: "Kasar", city: "Kasar", country: "India" });
    global.fetch.mockReturnValueOnce(json({ display_name: "A, B, C, D", address: { state: "KA" } }));
    expect((await reverseGeocodeFromCoords(1, 2)).address).toBe("A, B, C");
  });
});

describe("BigDataCloud (fallback)", () => {
  it("used when Nominatim fails; locality + city, never state as city", async () => {
    global.fetch
      .mockReturnValueOnce(json({}, false, 429))
      .mockReturnValueOnce(json({ city: "Pune", locality: "Baner", principalSubdivision: "Maharashtra", postcode: "411045", countryName: "India" }));
    await expect(reverseGeocodeFromCoords(1, 2)).resolves.toEqual({ address: "Baner, Pune", city: "Pune", state: "Maharashtra", zip: "411045", country: "India" });
    expect(global.fetch.mock.calls[1][0]).toContain("api.bigdatacloud.net");
  });

  it("city from administrative entries; address from locality or city", async () => {
    global.fetch.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(json({ localityInfo: { administrative: [{ name: "Region" }, { name: "Nashik", description: "City in India" }] } }));
    await expect(reverseGeocodeFromCoords(1, 2)).resolves.toMatchObject({ city: "Nashik", address: "Nashik", country: "India" });
    global.fetch.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(json({ locality: "Pune", city: "Pune" }));
    expect((await reverseGeocodeFromCoords(1, 2)).address).toBe("Pune");
    global.fetch.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(json({ localityInfo: { administrative: [{ name: "Only" }] } }));
    expect((await reverseGeocodeFromCoords(1, 2)).city).toBe("Only");
  });

  it("both failing rejects", async () => {
    global.fetch.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(json({}, false, 500));
    await expect(reverseGeocodeFromCoords(1, 2)).rejects.toThrow("BigDataCloud HTTP 500");
    global.fetch.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(json({}));
    await expect(reverseGeocodeFromCoords(1, 2)).rejects.toThrow("No address returned");
  });
});
