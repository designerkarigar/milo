import { getAuthToken } from "./getAuthToken";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../../firebase";

jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn() }));
jest.mock("../../../firebase", () => ({ auth: { currentUser: null } }));

const b64 = (obj) => btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (claims) => `${b64({ alg: "RS256" })}.${b64(claims)}.sig`;
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;
const COGNITO = jwt({ iss: "https://cognito-idp.ap-south-1.amazonaws.com/pool", exp: inOneHour() });
const EXPIRED_COGNITO = jwt({ iss: "https://cognito-idp.ap-south-1.amazonaws.com/pool", exp: 1000 });
const FIREBASE_STORED = jwt({ iss: "https://securetoken.google.com/miloapp", exp: inOneHour() });

const setPath = (path) => window.history.pushState({}, "", path);
const firebaseUser = (token) => ({ getIdToken: jest.fn().mockResolvedValue(token) });

beforeEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  localStorage.clear();
  auth.currentUser = null;
  setPath("/home");
  // No session restored: the listener reports "signed out" right away.
  onAuthStateChanged.mockImplementation((_auth, cb) => {
    cb(null);
    return jest.fn();
  });
});

describe("getAuthToken", () => {
  it("signed out with nothing stored → null; the logged-out marker '0' counts as nothing", async () => {
    await expect(getAuthToken()).resolves.toBeNull();
    localStorage.setItem("idToken", "0");
    await expect(getAuthToken()).resolves.toBeNull();
  });

  it("a live Firebase session wins on public pages, even over a stored Cognito token", async () => {
    localStorage.setItem("idToken", COGNITO);
    auth.currentUser = firebaseUser("fresh-firebase");
    await expect(getAuthToken()).resolves.toBe("fresh-firebase");
  });

  it("the admin panel uses the stored, unexpired Cognito token without touching Firebase", async () => {
    localStorage.setItem("idToken", COGNITO);
    setPath("/dashboard/users");
    auth.currentUser = firebaseUser("fresh-firebase");
    await expect(getAuthToken()).resolves.toBe(COGNITO);
    expect(auth.currentUser.getIdToken).not.toHaveBeenCalled();
  });

  it("an expired Cognito token is never sent, on the panel or elsewhere", async () => {
    localStorage.setItem("idToken", EXPIRED_COGNITO);
    setPath("/dashboard");
    await expect(getAuthToken()).resolves.toBeNull();
  });

  it("no Firebase session → the valid Cognito token, else the stored Firebase token", async () => {
    localStorage.setItem("idToken", COGNITO);
    await expect(getAuthToken()).resolves.toBe(COGNITO);
    localStorage.setItem("idToken", FIREBASE_STORED);
    await expect(getAuthToken()).resolves.toBe(FIREBASE_STORED);
  });

  it("falls back to the stored token when refreshing the Firebase token fails", async () => {
    localStorage.setItem("idToken", FIREBASE_STORED);
    auth.currentUser = { getIdToken: jest.fn().mockRejectedValue(new Error("network")) };
    await expect(getAuthToken()).resolves.toBe(FIREBASE_STORED);
  });

  it("waits for Firebase to restore the session before deciding", async () => {
    let restore;
    const unsubscribe = jest.fn();
    onAuthStateChanged.mockImplementation((_auth, cb) => {
      restore = cb;
      return unsubscribe;
    });
    const pending = getAuthToken();
    await Promise.resolve();
    restore(firebaseUser("restored"));
    await expect(pending).resolves.toBe("restored");
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("gives up waiting after the timeout and treats the user as signed out", async () => {
    jest.useFakeTimers();
    onAuthStateChanged.mockImplementation(() => jest.fn()); // never fires
    const pending = getAuthToken();
    jest.advanceTimersByTime(5000);
    await expect(pending).resolves.toBeNull();
  });

  it("a malformed stored token is treated as a non-Cognito token", async () => {
    localStorage.setItem("idToken", "not-a-jwt");
    await expect(getAuthToken()).resolves.toBe("not-a-jwt");
    localStorage.setItem("idToken", "a.%%%.c");
    await expect(getAuthToken()).resolves.toBe("a.%%%.c");
  });
});
