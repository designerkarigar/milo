import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useLocation } from "./useLocation";
import { useCityList } from "./useCityList";

/**
 * A paged public directory listed nearest-first (day cares, vets).
 *
 * `fetchPage(pageNo, pageSize, lat, long, search, city)` loads one page. Behaviour:
 * - Waits for the user's location, then lists results near it. If the first unfiltered page near the user is empty
 *   (or that nearby query fails), it shows everything instead, and keeps doing so until the location changes.
 * - `search(text)`: a known city name filters by city; anything else is a free-text search. Both start at page 1.
 * - Only the latest request may update the list, so a slow response for an older page / search never overwrites a
 *   newer one.
 */
export const useNearbyDirectory = (fetchPage, { pageSize = 20, errorMessage }) => {
  const { location, isLocationLoading } = useLocation();
  const cityList = useCityList();
  const [query, setQuery] = useState({ page: 0, search: "", city: null });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const latestRequest = useRef(0);
  const showAllInstead = useRef(false);
  const { lat, long } = location;

  useEffect(() => {
    showAllInstead.current = false;
  }, [lat, long]);

  useEffect(() => {
    if (isLocationLoading) return;
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    const { page, search, city } = query;
    const nearby = lat != null && long != null && !city && !showAllInstead.current;
    const mayShowAllInstead = nearby && page === 0 && !search;

    (async () => {
      setLoading(true);
      try {
        let rows;
        try {
          rows = await fetchPage(page, pageSize, nearby ? lat : null, nearby ? long : null, search || null, city);
        } catch (error) {
          if (!mayShowAllInstead) throw error;
          rows = [];
        }
        if (mayShowAllInstead && rows.length === 0) {
          rows = await fetchPage(page, pageSize, null, null, null, null);
          if (isLatest()) showAllInstead.current = true;
        }
        if (!isLatest()) return;
        setItems(rows);
        setHasMore(rows.length === pageSize);
      } catch {
        if (!isLatest()) return;
        setItems([]);
        setHasMore(false);
        toast.error(errorMessage);
      } finally {
        if (isLatest()) setLoading(false);
      }
    })();
  }, [query, isLocationLoading, lat, long, fetchPage, pageSize, errorMessage]);

  const search = useCallback(
    (text) => {
      const typed = String(text || "").trim();
      const city = cityList.find((c) => c.toLowerCase() === typed.toLowerCase()) || null;
      setQuery({ page: 0, search: city ? "" : typed, city });
    },
    [cityList]
  );

  const goToPage = (page) => {
    setQuery((q) => ({ ...q, page }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const nextPage = () => {
    if (hasMore && !loading) goToPage(query.page + 1);
  };
  const prevPage = () => {
    if (query.page > 0 && !loading) goToPage(query.page - 1);
  };

  return { items, loading, page: query.page, hasMore, search, nextPage, prevPage };
};
