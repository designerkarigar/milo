import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { AuthProvider, useAuth } from "./AuthContext";
import { _Logout } from "../utils/Functions/Authentication/_Logout";
import { registerBrowserFcmToken, unregisterBrowserFcmToken } from "../utils/Functions/Notifications/browserFcmRegistration";

jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn(), signOut: jest.fn() }));
jest.mock("../firebase", () => ({ auth: { name: "test-auth" } }));
jest.mock("../utils/Functions/Authentication/_Logout", () => ({ _Logout: jest.fn() }));
jest.mock("../utils/Functions/Notifications/browserFcmRegistration", () => ({ registerBrowserFcmToken: jest.fn(), unregisterBrowserFcmToken: jest.fn() }));
jest.mock("../utils/Functions/Authentication/lostMemberSession", () => ({ handleLostMemberSession: jest.fn() }));
const { handleLostMemberSession } = require("../utils/Functions/Authentication/lostMemberSession");

let emitUser;
let auth;
const Probe = () => {
  auth = useAuth();
  return <p>{auth.currentUser ? `Signed in as ${auth.currentUser.uid}` : "Signed out"}</p>;
};
const mount = () => render(<AuthProvider><Probe /></AuthProvider>);
const signIn = (user) => act(() => emitUser(user));
// Let the fire-and-forget registration chain (then/catch/finally) finish.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

beforeEach(() => {
  localStorage.clear();
  onAuthStateChanged.mockImplementation((_auth, cb) => {
    emitUser = cb;
    return jest.fn();
  });
  registerBrowserFcmToken.mockResolvedValue(undefined);
  unregisterBrowserFcmToken.mockResolvedValue(undefined);
  firebaseSignOut.mockResolvedValue(undefined);
  _Logout.mockResolvedValue(undefined);
  handleLostMemberSession.mockReset().mockResolvedValue(false);
});

it("when Firebase reports no user, checks for a member session it ended (e.g. a suspension)", () => {
  mount();
  signIn(null);
  expect(handleLostMemberSession).toHaveBeenCalledTimes(1);
  signIn({ uid: "u1" });
  expect(handleLostMemberSession).toHaveBeenCalledTimes(1);
});

it("our own sign-out isn't treated as a lost session", async () => {
  firebaseSignOut.mockImplementation(async () => emitUser(null));
  mount();
  signIn({ uid: "u1" });
  await act(() => auth.signOut());
  expect(handleLostMemberSession).not.toHaveBeenCalled();
});

it("renders nothing until Firebase reports the auth state", () => {
  mount();
  expect(onAuthStateChanged).toHaveBeenCalledWith({ name: "test-auth" }, expect.any(Function));
  expect(screen.queryByText(/Signed/)).toBeNull();
  signIn(null);
  expect(screen.getByText("Signed out")).toBeInTheDocument();
  expect(registerBrowserFcmToken).not.toHaveBeenCalled();
});

it("registers this browser for push once per sign-in, naming the Milo user", async () => {
  localStorage.setItem("username", "asha@x.org");
  mount();
  signIn({ uid: "u1", displayName: "Asha", email: "a@x.org" });
  expect(screen.getByText("Signed in as u1")).toBeInTheDocument();
  await waitFor(() => expect(registerBrowserFcmToken).toHaveBeenCalledWith("asha@x.org"));
  await settle();
  signIn({ uid: "u1", displayName: "Asha", email: "a@x.org" }); // token refresh: same session
  await settle();
  expect(registerBrowserFcmToken).toHaveBeenCalledTimes(1);

  localStorage.clear();
  signIn(null);
  signIn({ uid: "u2", email: "b@x.org" });
  await waitFor(() => expect(registerBrowserFcmToken).toHaveBeenLastCalledWith("b@x.org"));
  signIn(null);
  signIn({ uid: "u3", displayName: "Cara" });
  await waitFor(() => expect(registerBrowserFcmToken).toHaveBeenLastCalledWith("Cara"));
  signIn(null);
  signIn({ uid: "u4" });
  await waitFor(() => expect(registerBrowserFcmToken).toHaveBeenLastCalledWith(""));
});

it("signing out before registration finishes doesn't skip it on the next sign-in", async () => {
  let finish;
  registerBrowserFcmToken.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  mount();
  signIn({ uid: "u1" });
  signIn(null);
  finish();
  await settle();
  signIn({ uid: "u1" });
  await settle();
  expect(registerBrowserFcmToken).toHaveBeenCalledTimes(2);
});

it("switching straight to another account registers for that account", async () => {
  mount();
  signIn({ uid: "u1", email: "a@x.org" });
  await settle();
  signIn({ uid: "u2", email: "b@x.org" });
  await settle();
  expect(registerBrowserFcmToken.mock.calls).toEqual([["a@x.org"], ["b@x.org"]]);
});

it("a failed push registration doesn't break the session", async () => {
  registerBrowserFcmToken.mockRejectedValue(new Error("blocked"));
  mount();
  signIn({ uid: "u1" });
  await waitFor(() => expect(registerBrowserFcmToken).toHaveBeenCalledTimes(1));
  await settle();
  expect(screen.getByText("Signed in as u1")).toBeInTheDocument();
});

it("sign-out unregisters push first, then signs out of Firebase and Cognito", async () => {
  const order = [];
  unregisterBrowserFcmToken.mockImplementation(async () => order.push("unregister"));
  firebaseSignOut.mockImplementation(async () => order.push("firebase"));
  _Logout.mockImplementation(async () => order.push("cognito"));
  mount();
  signIn({ uid: "u1" });
  await act(() => auth.signOut());
  expect(order).toEqual(["unregister", "firebase", "cognito"]);
  expect(firebaseSignOut).toHaveBeenCalledWith({ name: "test-auth" });
  expect(screen.getByText("Signed out")).toBeInTheDocument();
});

it("sign-out always ends the session locally, logging what failed", async () => {
  const errors = jest.spyOn(console, "error").mockImplementation(() => {});
  unregisterBrowserFcmToken.mockRejectedValue(new Error("offline"));
  firebaseSignOut.mockRejectedValue(new Error("fb down"));
  _Logout.mockRejectedValue(new Error("cognito down"));
  mount();
  signIn({ uid: "u1" });
  await act(() => auth.signOut());
  expect(screen.getByText("Signed out")).toBeInTheDocument();
  expect(errors).toHaveBeenCalledWith("Device unregister failed:", expect.objectContaining({ message: "offline" }));
  expect(errors).toHaveBeenCalledWith("Firebase sign out failed:", expect.objectContaining({ message: "fb down" }));
  expect(errors).toHaveBeenCalledWith("Cognito sign out failed:", expect.objectContaining({ message: "cognito down" }));
  errors.mockRestore();
});

it("stops listening on unmount", () => {
  const unsubscribe = jest.fn();
  onAuthStateChanged.mockReturnValue(unsubscribe);
  mount().unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});

it("outside a provider there is no user", () => {
  render(<Probe />);
  expect(screen.getByText("Signed out")).toBeInTheDocument();
});
