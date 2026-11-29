import { apiClient, unwrapList } from "./apiClient";

/**
 * Every record of a user-associated entity (vets, creches, …) for admin tables.
 *
 * The backend's `useQueryFilter=true` list returns everyone's records EXCEPT the caller's own,
 * and the plain list (`useQueryFilter=false`) returns ONLY the caller's own — so both are
 * fetched and merged by `uid`.
 */
export const fetchEntireCollection = async (entityPath) => {
  const [others, own] = await Promise.all([
    apiClient.get(entityPath, { params: { useQueryFilter: true, pageSize: 9999 } }),
    apiClient.get(entityPath, { params: { useQueryFilter: false, pageSize: 9999 } }),
  ]);

  const byUid = new Map();
  [...unwrapList(others), ...unwrapList(own)].forEach((record) => {
    if (record?.uid && !byUid.has(record.uid)) byUid.set(record.uid, record);
  });
  return [...byUid.values()];
};
