import { apiClient, unwrapFirst } from "../Api/apiClient";
import { mapWithConcurrency } from "../Others/mapWithConcurrency";

/**
 * Display names for userNames (other users' profiles are readable — PII-redacted — via
 * GET /user?useQueryFilter=true&userName=). At most 4 lookups in flight; results cached for the session.
 * The caller's own userName maps to "You" (the others-scope read excludes the caller).
 */
const cache = new Map(); // userName → Promise<string>
export const FALLBACK_NAME = "Milo member";

const lookup = (userName) => {
  if (!cache.has(userName)) {
    cache.set(
      userName,
      apiClient
        .get("/user", { params: { useQueryFilter: true, userName } })
        .then((r) => {
          const u = unwrapFirst(r) || {};
          return [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.name || FALLBACK_NAME;
        })
        .catch(() => FALLBACK_NAME)
    );
  }
  return cache.get(userName);
};

/** { userName: displayName } for the given users. */
export const fetchUserDisplayNames = async (userNames, myUserName = localStorage.getItem("username")) => {
  const unique = [...new Set((userNames || []).filter(Boolean))];
  const names = await mapWithConcurrency(unique, 4, (u) => (u === myUserName ? Promise.resolve("You") : lookup(u)));
  return Object.fromEntries(unique.map((u, i) => [u, names[i] || FALLBACK_NAME]));
};
