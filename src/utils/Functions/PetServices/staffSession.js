import { useCallback, useEffect, useState } from "react";
import { loggedInUser } from "../Users/loggedInUser";

/**
 * Who is using the dashboard, from GET /loggedInUser (`role` = the token's custom:role: "admin" | "agent" | none).
 * The backend enforces every permission; this only decides what the dashboard shows. One request per page load:
 * the promise is shared by every caller until `refreshStaffSession()`.
 */
let sessionPromise = null;
let sessionToken = null; // stored idToken the cached session belongs to (a new sign-in refetches)

export const DASHBOARD_ROLES = ["admin", "agent"];

/**
 * Profile → { userName, role, isAdmin, isStaff }. `role` is the token's custom:role; `customRole` (set by ops on the
 * user record) is the fallback because the backend accepts either (pet-services-router resolveActorRole).
 */
export const toStaffSession = (profile) => {
  const raw = profile?.role || profile?.customRole;
  const role = typeof raw === "string" ? raw : "";
  const userName = profile?.userName && profile.userName !== "Guest" ? profile.userName : "";
  return { userName, role, isAdmin: role === "admin", isStaff: Boolean(userName) && DASHBOARD_ROLES.includes(role) };
};

export const fetchStaffSession = () => {
  const token = localStorage.getItem("idToken");
  if (sessionPromise && token !== sessionToken) sessionPromise = null;
  if (!sessionPromise) {
    sessionToken = token;
    sessionPromise = loggedInUser()
      .then((profile) => {
        const session = toStaffSession(profile);
        // Keep the stored role in step so the sidebar and older checks agree with the token.
        if (session.role) localStorage.setItem("role", session.role);
        return session;
      })
      .catch((err) => {
        sessionPromise = null; // let the next call retry
        throw err;
      });
  }
  return sessionPromise;
};

export const refreshStaffSession = () => {
  sessionPromise = null;
  return fetchStaffSession();
};

/** React hook: { loading, error, session, reload }. */
export const useStaffSession = () => {
  const [state, setState] = useState({ loading: true, error: "", session: null });

  const load = useCallback(async (fresh = false) => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const session = await (fresh ? refreshStaffSession() : fetchStaffSession());
      setState({ loading: false, error: "", session });
    } catch (err) {
      setState({ loading: false, error: err.message || "We couldn't check your account.", session: null });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: () => load(true) };
};
