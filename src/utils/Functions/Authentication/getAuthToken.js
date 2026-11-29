import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../../firebase";

const STORED_TOKEN_KEY = "idToken";
const AUTH_READY_TIMEOUT_MS = 5000;

/** Session token persisted by both login flows; "0" is the logged-out marker. */
const readStoredToken = () => {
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
const isCognitoToken = (token) => {
  const issuer = decodeJwtPayload(token)?.iss;
  return typeof issuer === "string" && issuer.includes("cognito-idp");
};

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
 * - Admin (Cognito) session → the stored Cognito token, so admin-role checks keep working.
 * - Public (Firebase) session → a fresh Firebase ID token (auto-refreshed by the SDK).
 * - Otherwise → the stored token, or null when logged out.
 */
export const getAuthToken = async () => {
  const stored = readStoredToken();
  if (stored && isCognitoToken(stored)) return stored;

  const firebaseUser = await waitForFirebaseUser();
  if (firebaseUser) {
    try {
      return await firebaseUser.getIdToken();
    } catch {
      // Fall back to the stored token below.
    }
  }
  return stored;
};
