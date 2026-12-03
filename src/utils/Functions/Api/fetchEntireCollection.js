import { apiClient, unwrapList } from "./apiClient";

const defaultKeyOf = (record) => record?.uid;

/**
 * Every record of a user-associated entity (vets, creches, ngo, services, user, …) for admin tables.
 *
 * The backend's `useQueryFilter=true` list returns everyone's records EXCEPT the caller's own,
 * and the plain list (`useQueryFilter=false`) returns ONLY the caller's own — so both are
 * fetched and merged by key (`uid` by default; pass `keyOf` for entities keyed differently).
 * Records without a key are dropped. `params` are extra query filters applied to both reads (e.g. serviceType).
 */
export const fetchEntireCollection = async (entityPath, { keyOf = defaultKeyOf, params = {} } = {}) => {
  const [others, own] = await Promise.all([
    apiClient.get(entityPath, { params: { ...params, useQueryFilter: true, pageSize: 9999 } }),
    apiClient.get(entityPath, { params: { ...params, useQueryFilter: false, pageSize: 9999 } }),
  ]);

  const byKey = new Map();
  [...unwrapList(others), ...unwrapList(own)].forEach((record) => {
    const key = keyOf(record);
    if (key && !byKey.has(key)) byKey.set(key, record);
  });
  return [...byKey.values()];
};
