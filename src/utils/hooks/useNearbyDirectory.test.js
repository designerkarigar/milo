import { act, renderHook, waitFor } from "@testing-library/react";
import { toast } from "react-toastify";
import { useNearbyDirectory } from "./useNearbyDirectory";
import { useLocation } from "./useLocation";
import { useCityList } from "./useCityList";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
jest.mock("./useLocation", () => ({ useLocation: jest.fn() }));
jest.mock("./useCityList", () => ({ useCityList: jest.fn() }));

const CITIES = ["Pune", "Mumbai"];
const HERE = { location: { lat: 18.5, long: 73.8 }, isLocationLoading: false };
const rows = (n, tag = "r") => Array.from({ length: n }, (_, i) => ({ uid: `${tag}${i}` }));
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const setup = (fetchPage, opts = { pageSize: 2, errorMessage: "Couldn't load." }) => renderHook(() => useNearbyDirectory(fetchPage, opts));

beforeEach(() => {
  useLocation.mockReturnValue(HERE);
  useCityList.mockReturnValue(CITIES);
  window.scrollTo = jest.fn();
});

it("waits for the location, then lists results near the user", async () => {
  useLocation.mockReturnValue({ location: { lat: null, long: null }, isLocationLoading: true });
  const fetchPage = jest.fn().mockResolvedValue(rows(2));
  const { result, rerender } = setup(fetchPage);
  expect(result.current.loading).toBe(true);
  expect(fetchPage).not.toHaveBeenCalled();

  useLocation.mockReturnValue(HERE);
  rerender();
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(fetchPage).toHaveBeenCalledWith(0, 2, 18.5, 73.8, null, null);
  expect(result.current.items).toEqual(rows(2));
  expect(result.current.hasMore).toBe(true);
});

it("without a location it lists everything", async () => {
  useLocation.mockReturnValue({ location: { lat: null, long: null }, isLocationLoading: false });
  const fetchPage = jest.fn().mockResolvedValue(rows(1));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(fetchPage).toHaveBeenCalledWith(0, 2, null, null, null, null);
  expect(result.current.hasMore).toBe(false);
});

it("nothing nearby → shows everything, and keeps paging everything", async () => {
  const fetchPage = jest.fn().mockImplementation((page, size, lat) => Promise.resolve(lat != null ? [] : rows(2, `all${page}-`)));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.items).toEqual(rows(2, "all0-")));
  expect(fetchPage.mock.calls).toEqual([
    [0, 2, 18.5, 73.8, null, null],
    [0, 2, null, null, null, null],
  ]);

  act(() => result.current.nextPage());
  await waitFor(() => expect(result.current.items).toEqual(rows(2, "all1-")));
  expect(fetchPage).toHaveBeenLastCalledWith(1, 2, null, null, null, null);
  expect(result.current.page).toBe(1);
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
});

it("a failing nearby query also falls back to everything", async () => {
  const fetchPage = jest.fn().mockRejectedValueOnce(new Error("geo index down")).mockResolvedValueOnce(rows(1));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.items).toEqual(rows(1)));
  expect(toast.error).not.toHaveBeenCalled();
});

it("a new location tries nearby again", async () => {
  const fetchPage = jest.fn().mockImplementation((page, size, lat) => Promise.resolve(lat === 18.5 ? [] : rows(1, `at-${lat}-`)));
  const { result, rerender } = setup(fetchPage);
  await waitFor(() => expect(result.current.items).toEqual(rows(1, "at-null-")));
  useLocation.mockReturnValue({ location: { lat: 28.6, long: 77.2 }, isLocationLoading: false });
  rerender();
  await waitFor(() => expect(result.current.items).toEqual(rows(1, "at-28.6-")));
  expect(fetchPage).toHaveBeenLastCalledWith(0, 2, 28.6, 77.2, null, null);
});

it("a city name filters by city (not nearby); other text is a free-text search; both restart at page 1", async () => {
  const fetchPage = jest.fn().mockResolvedValue(rows(2));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.nextPage());
  await waitFor(() => expect(result.current.page).toBe(1));

  act(() => result.current.search(" pune "));
  await waitFor(() => expect(fetchPage).toHaveBeenLastCalledWith(0, 2, null, null, null, "Pune"));
  expect(result.current.page).toBe(0);

  act(() => result.current.search("grooming"));
  await waitFor(() => expect(fetchPage).toHaveBeenLastCalledWith(0, 2, 18.5, 73.8, "grooming", null));
});

it("a search with no results does not fall back to everything", async () => {
  const fetchPage = jest.fn().mockResolvedValueOnce(rows(2)).mockResolvedValueOnce([]);
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.search("unicorn"));
  await waitFor(() => expect(result.current.items).toEqual([]));
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

it("only the latest request updates the list (a slow older page can't overwrite a newer search)", async () => {
  const slowPage1 = deferred();
  const fetchPage = jest.fn().mockImplementation((page, size, lat, long, search) => {
    if (search) return Promise.resolve(rows(1, "search-"));
    if (page === 1) return slowPage1.promise;
    return Promise.resolve(rows(2, "p0-"));
  });
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.nextPage()); // page 1 request hangs…
  act(() => result.current.search("beagle")); // …the user searches meanwhile
  await waitFor(() => expect(result.current.items).toEqual(rows(1, "search-")));
  await act(async () => slowPage1.resolve(rows(2, "stale-")));
  expect(result.current.items).toEqual(rows(1, "search-"));
  expect(result.current.loading).toBe(false);
});

it("a stale failure is ignored too", async () => {
  const slow = deferred();
  const fetchPage = jest.fn().mockImplementation((page, size, lat, long, search) => (search ? Promise.resolve(rows(1)) : page === 1 ? slow.promise : Promise.resolve(rows(2))));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.nextPage());
  act(() => result.current.search("x"));
  await waitFor(() => expect(result.current.items).toEqual(rows(1)));
  await act(async () => slow.reject(new Error("late")));
  expect(toast.error).not.toHaveBeenCalled();
});

it("errors clear the list and are reported", async () => {
  const fetchPage = jest.fn().mockResolvedValueOnce(rows(2)).mockRejectedValueOnce(new Error("down"));
  const { result } = setup(fetchPage);
  await waitFor(() => expect(result.current.items).toHaveLength(2));
  act(() => result.current.nextPage());
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load."));
  expect(result.current.items).toEqual([]);
  expect(result.current.hasMore).toBe(false);
});

it("paging is guarded: no next without more results, no previous before page 1, nothing while loading", async () => {
  const first = deferred();
  const fetchPage = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValue(rows(1));
  const { result } = setup(fetchPage);
  act(() => result.current.nextPage()); // still loading
  act(() => result.current.prevPage());
  await act(async () => first.resolve(rows(2)));
  expect(result.current.page).toBe(0);

  act(() => result.current.nextPage());
  await waitFor(() => expect(result.current.hasMore).toBe(false));
  act(() => result.current.nextPage()); // last page
  expect(result.current.page).toBe(1);
  act(() => result.current.prevPage());
  await waitFor(() => expect(result.current.page).toBe(0));
  expect(fetchPage).toHaveBeenCalledTimes(3);
});
