import { okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

// The module memoizes per page load, so each test loads a fresh copy (with a fresh apiClient mock).
let lookup;
let apiClient;
beforeEach(() => {
  jest.resetModules();
  localStorage.clear();
  lookup = require("./locationLookup");
  apiClient = require("../Api/apiClient").apiClient;
});

const routes = (map) =>
  apiClient.get.mockImplementation((path, { params }) => {
    const key = path === "/lookup/city" ? `${path}:${params.state}` : path;
    const value = map[key];
    return value instanceof Error ? Promise.reject(value) : Promise.resolve(okResponse(value || []));
  });

it("countries/states/cities: public, trimmed, unique strings, memoized", async () => {
  routes({ "/lookup/country": [" India ", "India", 3, "", "Nepal"], "/lookup/state": ["MH"], "/lookup/city:MH": ["Pune"] });
  await expect(lookup.fetchCountries()).resolves.toEqual(["India", "Nepal"]);
  await lookup.fetchCountries();
  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(apiClient.get).toHaveBeenCalledWith("/lookup/country", { params: { pageSize: 2000 }, skipAuth: true });
  await expect(lookup.fetchStates("India")).resolves.toEqual(["MH"]);
  expect(apiClient.get).toHaveBeenLastCalledWith("/lookup/state", { params: { pageSize: 2000, country: "India" }, skipAuth: true });
  await expect(lookup.fetchCities("India", "MH")).resolves.toEqual(["Pune"]);
  await expect(lookup.fetchStates("")).resolves.toEqual([]);
  await expect(lookup.fetchCities("India", "")).resolves.toEqual([]);
});

it("a failed lookup is retried on the next call", async () => {
  apiClient.get.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(okResponse(["India"]));
  await expect(lookup.fetchCountries()).rejects.toThrow("down");
  await expect(lookup.fetchCountries()).resolves.toEqual(["India"]);
});

it("all cities: merged across states, sorted, cached in localStorage for a week", async () => {
  routes({ "/lookup/state": ["MH", "GA"], "/lookup/city:MH": ["Pune", "Mumbai"], "/lookup/city:GA": ["Panaji", "Pune"] });
  await expect(lookup.fetchAllCities()).resolves.toEqual(["Mumbai", "Panaji", "Pune"]);
  const stored = JSON.parse(localStorage.getItem("milo_city_index_v1"));
  expect(stored).toMatchObject({ country: "India", cities: ["Mumbai", "Panaji", "Pune"] });

  jest.resetModules();
  const fresh = require("./locationLookup");
  const freshClient = require("../Api/apiClient").apiClient;
  await expect(fresh.fetchAllCities("India")).resolves.toEqual(["Mumbai", "Panaji", "Pune"]);
  expect(freshClient.get).not.toHaveBeenCalled();
});

it("a partial build (a state failed) is returned but not cached; stale/corrupt caches are ignored", async () => {
  localStorage.setItem("milo_city_index_v1", JSON.stringify({ country: "India", savedAt: Date.now() - 8 * 24 * 3600 * 1000, cities: ["Old"] }));
  routes({ "/lookup/state": ["MH", "GA"], "/lookup/city:MH": ["Pune"], "/lookup/city:GA": new Error("down") });
  await expect(lookup.fetchAllCities()).resolves.toEqual(["Pune"]);
  expect(JSON.parse(localStorage.getItem("milo_city_index_v1")).cities).toEqual(["Old"]);

  jest.resetModules();
  localStorage.setItem("milo_city_index_v1", "{corrupt");
  const fresh = require("./locationLookup");
  require("../Api/apiClient").apiClient.get.mockResolvedValue(okResponse([]));
  await expect(fresh.fetchAllCities("Nepal")).resolves.toEqual([]);
});
