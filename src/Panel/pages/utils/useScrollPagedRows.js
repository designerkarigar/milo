import { useCallback, useEffect, useRef, useState } from "react";

const byUid = (row) => row?.uid;
const freshState = () => ({ pageNo: 0, hasMore: true, pending: null, paused: false, keys: new Set() });

/**
 * Rows for an admin grid that loads page by page. `loadPage(pageNo, pageSize)` → { items, hasMore }.
 * `loadMore()` fetches the next page (ignored while one is in flight, after the last page, or after an error until
 * `retry()`); `loadAll()` keeps going to the end (useful before filtering). Rows are deduped by `keyOf`.
 * Everything resets when `loadPage` changes.
 */
export const useScrollPagedRows = (loadPage, { pageSize = 50, keyOf = byUid } = {}) => {
  const [rows, setRows] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const state = useRef(freshState());

  const fetchPage = useCallback(async (s) => {
    const first = s.pageNo === 0;
    if (first) setLoading(true);
    else setLoadingMore(true);
    try {
      const { items, hasMore: more } = await loadPage(s.pageNo, pageSize);
      if (s !== state.current) return false; // reset while loading
      const fresh = (items || []).filter((row) => {
        const key = keyOf(row);
        if (!key || s.keys.has(key)) return false;
        s.keys.add(key);
        return true;
      });
      s.pageNo += 1;
      s.hasMore = Boolean(more);
      setRows((prev) => (first ? fresh : [...prev, ...fresh]));
      setHasMore(s.hasMore);
      setError("");
      return s.hasMore;
    } catch (err) {
      if (s !== state.current) return false;
      s.paused = true;
      setError(err.message || "Could not load more rows.");
      return false;
    } finally {
      s.pending = null;
      if (s === state.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [loadPage, pageSize, keyOf]);

  // Concurrent callers (scroll, fill check, "load all") share the request already in flight.
  // Resolves true while more pages remain.
  const fetchNext = useCallback(() => {
    const s = state.current;
    if (s.pending) return s.pending;
    if (!s.hasMore || s.paused) return Promise.resolve(false);
    s.pending = fetchPage(s);
    return s.pending;
  }, [fetchPage]);

  useEffect(() => {
    state.current = freshState();
    setRows([]);
    setHasMore(true);
    setError("");
    fetchNext();
  }, [fetchNext]);

  const loadAll = useCallback(async () => {
    // eslint-disable-next-line no-await-in-loop
    while (await fetchNext()) { /* next page */ }
  }, [fetchNext]);

  const retry = useCallback(() => {
    state.current.paused = false;
    setError("");
    fetchNext();
  }, [fetchNext]);

  // After a row action: change one row's fields, or drop it, in place (no reload, scroll position kept).
  const updateRow = useCallback((key, patch) => setRows((prev) => prev.map((row) => (keyOf(row) === key ? { ...row, ...patch } : row))), [keyOf]);
  const removeRow = useCallback((key) => setRows((prev) => prev.filter((row) => keyOf(row) !== key)), [keyOf]);

  return { rows, hasMore, loading, loadingMore, error, loadMore: fetchNext, loadAll, retry, updateRow, removeRow };
};
