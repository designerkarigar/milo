import { apiClient, unwrapList } from "./apiClient";

const defaultKeyOf = (record) => record?.uid;

/**
 * One page of a user-associated entity (vets, creches, ngo, services, user, …) for admin tables that load as you scroll.
 *
 * Same scoping as fetchEntireCollection: `useQueryFilter=true` pages through everyone else's records, and the
 * caller's own records (`useQueryFilter=false`, few) are merged into page 0. `hasMore` is true while the others'
 * page came back full. Records without a key are dropped; callers dedupe across pages by the same key.
 */
export const fetchCollectionPage = async (entityPath, { pageNo = 0, pageSize = 50, keyOf = defaultKeyOf, params = {} } = {}) => {
  const [others, own] = await Promise.all([
    apiClient.get(entityPath, { params: { ...params, useQueryFilter: true, pageNo, pageSize } }),
    pageNo === 0 ? apiClient.get(entityPath, { params: { ...params, useQueryFilter: false, pageSize: 9999 } }) : null,
  ]);
  const othersRows = unwrapList(others);
  const byKey = new Map();
  [...(own ? unwrapList(own) : []), ...othersRows].forEach((record) => {
    const key = keyOf(record);
    if (key && !byKey.has(key)) byKey.set(key, record);
  });
  return { items: [...byKey.values()], hasMore: othersRows.length === pageSize };
};
