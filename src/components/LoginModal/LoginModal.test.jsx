import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  FacebookAuthProvider,
} from "firebase/auth";
import LoginModal from "./LoginModal";
import { auth } from "../../firebase";
import { syncMiloProfileAfterFirebaseAuth } from "../../utils/Functions/Authentication/syncMiloProfileAfterFirebaseAuth";
import { containerOf } from "../../testSupport/dom";

jest.mock("firebase/auth", () => {
  function MockFacebookAuthProvider() {
    this.providerId = "facebook.com";
  }
  MockFacebookAuthProvider.credentialFromError = jest.fn();

  return {
    signInWithEmailAndPassword: jest.fn(),
    createUserWithEmailAndPassword: jest.fn(),
    signInWithPopup: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    signInWithPhoneNumber: jest.fn(),
    signOut: jest.fn(),
    linkWithCredential: jest.fn(),
    fetchSignInMethodsForEmail: jest.fn(),
    RecaptchaVerifier: jest.fn(),
    GoogleAuthProvider: function GoogleAuthProvider() {
      this.providerId = "google.com";
    },
    FacebookAuthProvider: MockFacebookAuthProvider,
  };
});
jest.mock("../../firebase", () => ({ auth: { currentUser: null } }));
jest.mock("../../utils/Functions/Authentication/syncMiloProfileAfterFirebaseAuth", () => ({ syncMiloProfileAfterFirebaseAuth: jest.fn() }));

const user = { uid: "u1", email: "a@x.org" };
const show = (props = {}) => {
  const onClose = jest.fn();
  render(<LoginModal isOpen onClose={onClose} {...props} />);
  return onClose;
};
const alertText = () => screen.getByRole("alert").textContent;
const fillEmail = (email = "a@x.org", password = "secret1") => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
};
const submitEmail = () => fireEvent.submit(screen.getByLabelText("Email").form);
const enterPhone = (code, number) => {
  fireEvent.change(screen.getByLabelText("Country code"), { target: { value: code } });
  fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: number } });
  fireEvent.submit(screen.getByLabelText("Phone Number").form);
};
const verifier = () => ({ clear: jest.fn() });

beforeEach(() => {
  delete window.grecaptcha;
  window.recaptchaVerifier = null;
  auth.currentUser = null;
  localStorage.clear();
  syncMiloProfileAfterFirebaseAuth.mockResolvedValue(undefined);
  RecaptchaVerifier.mockImplementation(verifier);
  fetchSignInMethodsForEmail.mockResolvedValue([]);
  linkWithCredential.mockResolvedValue({ user });
  FacebookAuthProvider.credentialFromError.mockReturnValue({ providerId: "facebook.com" });
  signOut.mockResolvedValue(undefined);
});

it("renders nothing when closed", () => {
  render(<LoginModal isOpen={false} onClose={jest.fn()} />);
  expect(screen.queryByRole("heading")).toBeNull();
});

it("shows why it opened; the backdrop and × close it, the card doesn't", () => {
  const onClose = show({ notice: "Sign in to continue to My Pets" });
  expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Sign in to continue to My Pets");
  fireEvent.click(screen.getByRole("heading", { name: "Login" }));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(containerOf(screen.getByRole("heading", { name: "Login" }), ".modal-overlay"));
  expect(onClose).toHaveBeenCalledTimes(2);
});

describe("email", () => {
  it("logs in, syncs the Milo profile and closes", async () => {
    signInWithEmailAndPassword.mockResolvedValue({ user });
    const onClose = show();
    fillEmail();
    submitEmail();
    expect(screen.getByRole("button", { name: "Please wait..." })).toBeDisabled();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, "a@x.org", "secret1");
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  it("uses a reCAPTCHA Enterprise token when available, but never depends on it", async () => {
    const execute = jest.fn().mockResolvedValueOnce("token").mockRejectedValueOnce(new Error("blocked"));
    window.grecaptcha = { enterprise: { ready: (cb) => cb(), execute } };
    signInWithEmailAndPassword.mockResolvedValue({ user });
    createUserWithEmailAndPassword.mockResolvedValue({ user });
    const onClose = show();
    fillEmail();
    submitEmail();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(execute).toHaveBeenCalledWith(expect.any(String), { action: "LOGIN" });

    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    fillEmail("new@x.org");
    submitEmail();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
    expect(execute).toHaveBeenLastCalledWith(expect.any(String), { action: "SIGNUP" });
  });

  it("signs up on the Sign Up tab (no forgot-password there)", async () => {
    createUserWithEmailAndPassword.mockResolvedValue({ user });
    const onClose = show();
    fireEvent.click(screen.getAllByRole("button", { name: "Sign Up" })[0]);
    expect(screen.getByRole("heading", { name: "Sign Up" })).toBeInTheDocument();
    expect(screen.getByText("Create a new account to get started")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Forgot Password?" })).toBeNull();
    fillEmail("new@x.org");
    submitEmail();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(auth, "new@x.org", "secret1");
  });

  it.each([
    ["auth/user-not-found", "No account found with this email."],
    ["auth/user-disabled", "This account has been suspended. If you think this is a mistake, contact the Milo team."],
    ["auth/wrong-password", "Incorrect password."],
    ["auth/email-already-in-use", "This email is already registered."],
    ["auth/weak-password", "Password should be at least 6 characters."],
    ["auth/invalid-email", "Invalid email address."],
    ["auth/something-new", "An error occurred. Please try again."],
  ])("Firebase %s is explained", async (code, message) => {
    signInWithEmailAndPassword.mockRejectedValue({ code });
    const onClose = show();
    fillEmail();
    submitEmail();
    await waitFor(() => expect(alertText()).toBe(message));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a failed Milo profile sync signs Firebase back out and clears the stored session", async () => {
    signInWithEmailAndPassword.mockResolvedValue({ user });
    syncMiloProfileAfterFirebaseAuth.mockRejectedValue(new Error("Your account is suspended."));
    signOut.mockRejectedValue(new Error("already out"));
    const onClose = show();
    fillEmail();
    submitEmail();
    await waitFor(() => expect(alertText()).toBe("Your account is suspended."));
    expect(signOut).toHaveBeenCalledWith(auth);
    expect(localStorage.getItem("idToken")).toBe("0");
    expect(localStorage.getItem("username")).toBe("none");
    expect(localStorage.getItem("role")).toBe("");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("an error with neither code nor message gets the generic text", async () => {
    signInWithEmailAndPassword.mockRejectedValue({});
    show();
    fillEmail();
    submitEmail();
    await waitFor(() => expect(alertText()).toBe("An error occurred. Please try again."));
  });

  it("forgot password needs an email, then sends the reset", async () => {
    sendPasswordResetEmail.mockResolvedValueOnce(undefined).mockRejectedValueOnce({ code: "auth/user-not-found" });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    expect(alertText()).toBe("Please enter your email address first");
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@x.org" } });
    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    await waitFor(() => expect(alertText()).toBe("Password reset email sent! Check your inbox."));
    expect(sendPasswordResetEmail).toHaveBeenCalledWith(auth, "a@x.org");
    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    await waitFor(() => expect(alertText()).toBe("No account found with this email."));
  });

  it("switching tabs clears the form and errors", async () => {
    show();
    fillEmail("");
    fireEvent.click(screen.getByRole("button", { name: "Forgot Password?" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Sign Up" })[0]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Password")).toHaveValue("");
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]);
    expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
  });
});

describe("Google and Facebook", () => {
  it.each([
    ["Continue with Google", "google.com", "GOOGLE_LOGIN"],
    ["Continue with Facebook", "facebook.com", "FACEBOOK_LOGIN"],
  ])("%s signs in through a popup", async (button, providerId, action) => {
    const execute = jest.fn().mockResolvedValue("token");
    window.grecaptcha = { enterprise: { ready: (cb) => cb(), execute } };
    signInWithPopup.mockResolvedValue({ user });
    const onClose = show();
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(screen.getByRole("button", { name: button })).toBeDisabled();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(signInWithPopup).toHaveBeenCalledWith(auth, expect.objectContaining({ providerId }));
    expect(execute).toHaveBeenCalledWith(expect.any(String), { action });
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
  });

  it.each([
    ["Continue with Google", { code: "auth/popup-closed-by-user" }, "Sign-in popup was closed."],
    ["Continue with Google", new Error("Popup blocked"), "Popup blocked"],
    ["Continue with Facebook", {}, "An error occurred. Please try again."],
  ])("%s failures are explained (%j)", async (button, failure, message) => {
    signInWithPopup.mockRejectedValue(failure);
    const onClose = show();
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(alertText()).toBe(message));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: button })).toBeEnabled();
  });
});

describe("Facebook account linking", () => {
  const pendingCredential = { providerId: "facebook.com", secret: "do-not-log" };
  const existingConflict = {
    code: "auth/account-exists-with-different-credential",
    customData: { email: "a@x.org" },
  };

  const openLinkingDialog = async (methods = []) => {
    FacebookAuthProvider.credentialFromError.mockReturnValue(pendingCredential);
    fetchSignInMethodsForEmail.mockResolvedValue(methods);
    signInWithPopup.mockRejectedValueOnce(existingConflict);
    const onClose = show();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Facebook" }));
    expect(await screen.findByRole("heading", { name: "Connect Facebook" })).toBeInTheDocument();
    return onClose;
  };

  it("opens the linking dialog instead of a dead-end error", async () => {
    const onClose = await openLinkingDialog(["google.com", "password"]);
    expect(FacebookAuthProvider.credentialFromError).toHaveBeenCalledWith(existingConflict);
    expect(fetchSignInMethodsForEmail).toHaveBeenCalledWith(auth, "a@x.org");
    expect(screen.getByText(/existing Milo account/i)).toBeInTheDocument();
    expect(screen.getByText("a@x.org")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("a@x.org");
    expect(onClose).not.toHaveBeenCalled();
    expect(linkWithCredential).not.toHaveBeenCalled();
  });

  it("falls back to Google and email/password when enumeration protection hides methods", async () => {
    await openLinkingDialog([]);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("links Facebook after email sign-in, syncs the Milo profile, and closes", async () => {
    const onClose = await openLinkingDialog(["password"]);
    signInWithEmailAndPassword.mockResolvedValue({ user });
    auth.currentUser = user;
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret1" } });
    fireEvent.submit(screen.getByLabelText("Email").form);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, "a@x.org", "secret1");
    expect(linkWithCredential).toHaveBeenCalledWith(user, pendingCredential);
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it("links Facebook after Google sign-in on the existing account", async () => {
    const onClose = await openLinkingDialog(["google.com"]);
    signInWithPopup.mockResolvedValueOnce({ user });
    auth.currentUser = user;
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(linkWithCredential).toHaveBeenCalledWith(user, pendingCredential);
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
  });

  it("rejects the wrong Google account without linking", async () => {
    await openLinkingDialog(["google.com"]);
    const wrongUser = { uid: "other", email: "other@x.org" };
    signInWithPopup.mockResolvedValueOnce({ user: wrongUser });
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() =>
      expect(alertText()).toMatch(/doesn't match|Sign in with the Milo account for a@x\.org/i)
    );
    expect(linkWithCredential).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledWith(auth);
    expect(syncMiloProfileAfterFirebaseAuth).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Connect Facebook" })).toBeInTheDocument();
  });

  it("explains an expired Facebook credential and leaves linking", async () => {
    const onClose = await openLinkingDialog(["password"]);
    signInWithEmailAndPassword.mockResolvedValue({ user });
    linkWithCredential.mockRejectedValue({ code: "auth/invalid-credential" });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret1" } });
    fireEvent.submit(screen.getByLabelText("Email").form);
    await waitFor(() => expect(alertText()).toMatch(/Facebook sign-in expired/i));
    expect(signOut).toHaveBeenCalledWith(auth);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Connect Facebook" })).toBeNull();
  });

  it("explains credential-already-in-use without creating a duplicate session", async () => {
    await openLinkingDialog(["password"]);
    signInWithEmailAndPassword.mockResolvedValue({ user });
    linkWithCredential.mockRejectedValue({ code: "auth/credential-already-in-use" });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret1" } });
    fireEvent.submit(screen.getByLabelText("Email").form);
    await waitFor(() => expect(alertText()).toMatch(/already connected to a different Milo account/i));
    expect(signOut).toHaveBeenCalledWith(auth);
    expect(syncMiloProfileAfterFirebaseAuth).not.toHaveBeenCalled();
  });

  it("treats provider-already-linked as success and finishes login", async () => {
    const onClose = await openLinkingDialog(["password"]);
    signInWithEmailAndPassword.mockResolvedValue({ user });
    auth.currentUser = user;
    linkWithCredential.mockRejectedValue({ code: "auth/provider-already-linked" });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret1" } });
    fireEvent.submit(screen.getByLabelText("Email").form);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
  });

  it("Cancel returns to the normal login form", async () => {
    await openLinkingDialog(["google.com", "password"]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Facebook" })).toBeInTheDocument();
  });

  it("closing the modal clears linking without finishing login", async () => {
    const onClose = await openLinkingDialog(["password"]);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
    expect(linkWithCredential).not.toHaveBeenCalled();
    expect(syncMiloProfileAfterFirebaseAuth).not.toHaveBeenCalled();
  });

  it("falls back to a plain error when the pending credential cannot be recovered", async () => {
    FacebookAuthProvider.credentialFromError.mockReturnValue(null);
    signInWithPopup.mockRejectedValue(existingConflict);
    const onClose = show();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Facebook" }));
    await waitFor(() =>
      expect(alertText()).toMatch(/account already exists.*different sign-in method/i)
    );
    expect(screen.queryByRole("heading", { name: "Connect Facebook" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("phone", () => {
  it("sends a code, then verifies it", async () => {
    const confirm = jest.fn().mockImplementation(async () => {
      auth.currentUser = user;
    });
    signInWithPhoneNumber.mockResolvedValue({ confirm });
    const onClose = show();
    enterPhone("91", "98765 43210");
    expect(screen.getByLabelText("Phone Number")).toHaveValue("9876543210"); // digits only
    expect(screen.getByRole("button", { name: "Sending code..." })).toBeDisabled();
    expect(await screen.findByLabelText("Verification Code")).toBeInTheDocument();
    expect(RecaptchaVerifier).toHaveBeenCalledWith(auth, "recaptcha-container", expect.objectContaining({ size: "invisible" }));
    expect(signInWithPhoneNumber).toHaveBeenCalledWith(auth, "+919876543210", window.recaptchaVerifier);
    const used = window.recaptchaVerifier;

    fireEvent.change(screen.getByLabelText("Verification Code"), { target: { value: "12a3456" } });
    expect(screen.getByLabelText("Verification Code")).toHaveValue("123456");
    fireEvent.submit(screen.getByLabelText("Verification Code").form);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalledWith("123456");
    expect(syncMiloProfileAfterFirebaseAuth).toHaveBeenCalledWith(user);
    expect(used.clear).toHaveBeenCalled();
    expect(window.recaptchaVerifier).toBeNull();
    expect(screen.getByLabelText("Phone Number")).toHaveValue("");
  });

  it("missing or short numbers are rejected before calling Firebase", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    show();
    enterPhone("", "9876543210");
    await waitFor(() => expect(alertText()).toBe("Please enter both country code and phone number"));
    enterPhone("1", "12345");
    await waitFor(() => expect(alertText()).toBe("Please enter a valid phone number"));
    expect(signInWithPhoneNumber).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it.each([
    [{ code: "auth/invalid-phone-number" }, "Invalid phone number."],
    [{ code: "auth/quota-exceeded" }, "Phone authentication quota exceeded. Please try again later."],
    [{ code: "auth/captcha-check-failed" }, /^reCAPTCHA verification failed/],
    [new Error("CAPTCHA_CHECK_FAILED"), /^reCAPTCHA verification failed/],
    [{ code: "auth/invalid-app-credential" }, /^Phone sign-in isn't available right now/],
    [{ code: "auth/app-not-authorized" }, /^Phone sign-in isn't available right now/],
  ])("send failures are explained and the verifier is reset (%j)", async (failure, message) => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    signInWithPhoneNumber.mockRejectedValue(failure);
    show();
    enterPhone("91", "9876543210");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(message));
    expect(window.recaptchaVerifier).toBeNull();
    expect(screen.queryByLabelText("Verification Code")).toBeNull();
    errors.mockRestore();
  });

  it.each([
    ["auth/invalid-app-credential", /API key and app id/],
    ["auth/app-not-authorized", /Authorized domains/],
  ])("configuration problems (%s) keep setup details out of the member's view and log them for operators", async (code, hint) => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    signInWithPhoneNumber.mockRejectedValue({ code });
    show();
    enterPhone("91", "9876543210");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Phone sign-in isn't available right now."));
    expect(screen.getByRole("alert")).not.toHaveTextContent(/Firebase|REACT_APP_|Console/);
    expect(errors).toHaveBeenCalledWith("Phone auth error:", expect.objectContaining({ code, operatorHint: expect.stringMatching(hint) }));
    errors.mockRestore();
  });

  it("a verifier that can't be created is reported", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    RecaptchaVerifier.mockImplementation(() => {
      throw new Error("bad site key");
    });
    show();
    enterPhone("91", "9876543210");
    await waitFor(() => expect(alertText()).toBe("Failed to initialize reCAPTCHA: bad site key"));
    errors.mockRestore();
  });

  it("an old verifier is cleared before a new one is made, even if clearing fails", async () => {
    const stale = { clear: jest.fn(() => { throw new Error("gone"); }) };
    window.recaptchaVerifier = stale;
    signInWithPhoneNumber.mockResolvedValue({ confirm: jest.fn() });
    show();
    enterPhone("44", "7700900123");
    await screen.findByLabelText("Verification Code");
    expect(stale.clear).toHaveBeenCalled();
    expect(window.recaptchaVerifier).not.toBe(stale);
  });

  it("an expired reCAPTCHA drops the verifier so the next send makes a new one", async () => {
    signInWithPhoneNumber.mockResolvedValue({ confirm: jest.fn() });
    show();
    enterPhone("91", "9876543210");
    await screen.findByLabelText("Verification Code");
    const made = window.recaptchaVerifier;
    const { callback, "expired-callback": expired } = RecaptchaVerifier.mock.calls[0][2];
    callback("solved");
    made.clear.mockImplementation(() => {
      throw new Error("already cleared");
    });
    expired();
    expect(window.recaptchaVerifier).toBeNull();
    expired(); // nothing left to clear
  });

  it.each([
    [{ code: "auth/invalid-verification-code" }, "Invalid verification code."],
    [{}, "Invalid verification code. Please try again."],
  ])("a wrong code is explained and the form stays (%j)", async (failure, message) => {
    signInWithPhoneNumber.mockResolvedValue({ confirm: jest.fn().mockRejectedValue(failure) });
    const onClose = show();
    enterPhone("91", "9876543210");
    fireEvent.change(await screen.findByLabelText("Verification Code"), { target: { value: "000000" } });
    fireEvent.submit(screen.getByLabelText("Verification Code").form);
    await waitFor(() => expect(alertText()).toBe(message));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a confirmed code without a Firebase user is reported", async () => {
    signInWithPhoneNumber.mockResolvedValue({ confirm: jest.fn().mockResolvedValue({}) });
    show();
    enterPhone("91", "9876543210");
    fireEvent.change(await screen.findByLabelText("Verification Code"), { target: { value: "123456" } });
    fireEvent.submit(screen.getByLabelText("Verification Code").form);
    await waitFor(() => expect(alertText()).toBe("Phone sign-in did not complete."));
    expect(syncMiloProfileAfterFirebaseAuth).not.toHaveBeenCalled();
  });

  it("Back returns to the number; switching tabs resets the phone flow", async () => {
    signInWithPhoneNumber.mockResolvedValue({ confirm: jest.fn() });
    show();
    enterPhone("91", "9876543210");
    fireEvent.change(await screen.findByLabelText("Verification Code"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Phone Number")).toHaveValue("9876543210");

    enterPhone("91", "9876543210");
    await screen.findByLabelText("Verification Code");
    const made = window.recaptchaVerifier;
    fireEvent.click(screen.getAllByRole("button", { name: "Sign Up" })[0]);
    expect(screen.getByLabelText("Phone Number")).toHaveValue("");
    expect(made.clear).toHaveBeenCalled();
    expect(window.recaptchaVerifier).toBeNull();
  });
});
