import { getLostFoundStableId } from "./lostFoundUtils";

/** Server search needs at least this many characters (backend rejects shorter queries). */
export const MIN_SERVER_SEARCH_LENGTH = 2;

/**
 * Loaded page + server text search, deduped by uid (page rows first). The page rows are fresh; the search
 * index catches matches on other pages but can lag behind brand-new reports, so neither alone is enough.
 */
export function mergeSearchResults(pageRows = [], searchRows = []) {
  const seen = new Set();
  return [...pageRows, ...searchRows].filter((row) => {
    const key = getLostFoundStableId(row) || row?.uid;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Client-side text match on the loaded page. Server search hits already matched the query → always kept. */
export function matchesFreeTextSearch(record, searchText) {
  if (record?._fromSearch) return true;
  const needle = String(searchText || "").trim().toLowerCase();
  if (!needle) return true;

  return [
    record?.name,
    record?.petType,
    record?.breed,
    record?.color,
    record?.gender,
    record?.status,
    record?.description,
    record?.country,
    record?.state,
    record?.city,
    record?.location?.country,
    record?.location?.state,
    record?.location?.city,
  ].some((value) => String(value || "").toLowerCase().includes(needle));
}
