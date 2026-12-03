import { apiClient, unwrapList } from "../Api/apiClient";
import { forEachWithConcurrency } from "../Others/forEachWithConcurrency";

/**
 * Location reference data (public GET /lookup/country | state?country | city?country&state; plain string lists).
 * Cities exist only per state, so an India-wide city index is built from all states once and cached in
 * localStorage for a week (≈ 36 small requests, 4 at a time). Everything is memoized per page load.
 */

const memo = new Map();
const once = (key, loader) => {
  if (!memo.has(key)) {
    memo.set(
      key,
      loader().catch((err) => {
        memo.delete(key); // allow a retry after a failure
        throw err;
      })
    );
  }
  return memo.get(key);
};

const names = (response) => [...new Set(unwrapList(response).filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim()))];
const get = (path, params) => apiClient.get(path, { params: { pageSize: 2000, ...params }, skipAuth: true });

export const fetchCountries = () => once("countries", async () => names(await get("/lookup/country")));
export const fetchStates = (country) => once(`states:${country}`, async () => (country ? names(await get("/lookup/state", { country })) : []));
export const fetchCities = (country, state) => once(`cities:${country}:${state}`, async () => (country && state ? names(await get("/lookup/city", { country, state })) : []));

const INDEX_KEY = "milo_city_index_v1";
const INDEX_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const readIndex = (country) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(INDEX_KEY) || "null");
    if (parsed && parsed.country === country && Date.now() - parsed.savedAt < INDEX_TTL_MS && Array.isArray(parsed.cities) && parsed.cities.length) return parsed.cities;
  } catch {
    // corrupt cache → rebuild
  }
  return null;
};

/** Every city of a country (sorted, unique). Partial results are not cached, so a failed state is retried later. */
export const fetchAllCities = (country = "India") =>
  once(`allCities:${country}`, async () => {
    const cached = readIndex(country);
    if (cached) return cached;
    const states = await fetchStates(country);
    const all = new Set();
    let failures = 0;
    await forEachWithConcurrency(states, 4, async (state) => {
      try {
        (await fetchCities(country, state)).forEach((c) => all.add(c));
      } catch {
        failures += 1;
      }
    });
    const cities = [...all].sort((a, b) => a.localeCompare(b));
    if (!failures && cities.length) {
      try {
        localStorage.setItem(INDEX_KEY, JSON.stringify({ country, savedAt: Date.now(), cities }));
      } catch {
        // storage full / disabled — the in-memory copy still works
      }
    }
    return cities;
  });
