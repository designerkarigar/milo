import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../../firebase";

const STORED_TOKEN_KEY = "idToken";
const AUTH_READY_TIMEOUT_MS = 5000;

/** Session token persisted by both login flows; "0" is the logged-out marker. */
export const readStoredToken = () => {
  const token = localStorage.getItem(STORED_TOKEN_KEY);
  return token && token !== "0" ? token : null;
};

const decodeJwtPayload = (token) => {
  const parts = String(token).split(".");
  if (parts.length < 2) return null;
  try {
    return JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
};

/** Admin panel sessions use Cognito tokens; the backend reads the admin role from their claims. */
export const isCognitoToken = (token) => {
  const issuer = decodeJwtPayload(token)?.iss;
  return typeof issuer === "string" && issuer.includes("cognito-idp");
};

const EXPIRY_SKEW_MS = 30 * 1000;

/** True when the JWT's `exp` has passed (or is about to). Tokens without `exp` are treated as valid. */
const isExpired = (token) => {
  const exp = Number(decodeJwtPayload(token)?.exp);
  return Number.isFinite(exp) && exp * 1000 <= Date.now() + EXPIRY_SKEW_MS;
};

const isAdminPanelRoute = () => typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard");

/** Resolves once Firebase has restored the session (or after a timeout). */
const waitForFirebaseUser = () =>
  new Promise((resolve) => {
    if (auth.currentUser) {
      resolve(auth.currentUser);
      return;
    }
    let settled = false;
    let unsubscribe = null;
    let timer = null;
    const finish = (user) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (unsubscribe) unsubscribe();
      resolve(user);
    };
    timer = setTimeout(() => finish(auth.currentUser), AUTH_READY_TIMEOUT_MS);
    unsubscribe = onAuthStateChanged(auth, finish);
    // The listener may fire synchronously; release it if we already settled.
    if (settled) unsubscribe();
  });

/**
 * Token for the milo API `token` header.
 * - Admin panel (/dashboard) with a valid Cognito session → the stored Cognito token, so admin-role checks keep working.
 * - Anywhere else, a live Firebase session wins → a fresh Firebase ID token (auto-refreshed by the SDK). A Cognito
 *   token left in storage by a dashboard login must not turn public pages into the admin account's view.
 * - No Firebase session → the (unexpired) Cognito token, else the stored Firebase token, else null.
 * Expired Cognito tokens are never sent: admin login goes through /auth/signIn, so there is no session to refresh them.
 */
export const getAuthToken = async () => {
  const stored = readStoredToken();
  const storedIsCognito = Boolean(stored) && isCognitoToken(stored);
  const cognito = storedIsCognito && !isExpired(stored) ? stored : null;
  if (cognito && isAdminPanelRoute()) return cognito;

  const firebaseUser = await waitForFirebaseUser();
  if (firebaseUser) {
    try {
      return await firebaseUser.getIdToken();
    } catch {
      // Fall back to the stored token below.
    }
  }
  if (cognito) return cognito;
  return stored && !storedIsCognito ? stored : null;
};
