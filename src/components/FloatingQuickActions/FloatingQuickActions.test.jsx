import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import FloatingQuickActions from "./FloatingQuickActions";
import { useAuth } from "../../contexts/AuthContext";
import { auth } from "../../firebase";
import { getCurrentUserPetCount } from "../../utils/Functions/Pets/petLimitHelpers";
import { PET_LIMIT_MESSAGE } from "../../utils/Constants/petLimits";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../firebase", () => ({ auth: { currentUser: null } }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), warning: jest.fn() } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Pets/petLimitHelpers", () => ({ ...jest.requireActual("../../utils/Functions/Pets/petLimitHelpers"), getCurrentUserPetCount: jest.fn() }));
jest.mock("../LoginModal", () => ({
  LoginModal: ({ isOpen, onClose }) =>
    isOpen ? (
      <div role="dialog" aria-label="Sign in">
        <button type="button" onClick={onClose}>
          Dismiss
        </button>
      </div>
    ) : null,
}));

const fab = () => screen.getByRole("button", { name: "Open quick actions" });
const pick = (label) => {
  fireEvent.click(fab());
  fireEvent.click(screen.getByRole("button", { name: label }));
};
const signedIn = (yes = true) => useAuth.mockReturnValue({ currentUser: yes ? { uid: "u1" } : null });
const show = () => renderRoute(<FloatingQuickActions />, { url: "/home" });

beforeEach(() => {
  signedIn();
  getCurrentUserPetCount.mockResolvedValue(0);
});

it("the + button toggles the menu; a click elsewhere closes it", () => {
  show();
  expect(fab()).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("button", { name: "Lost n found" })).toBeNull(); // hidden while closed
  fireEvent.click(fab());
  expect(fab()).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("button", { name: "Lost n found" })).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("button", { name: "Lost n found" }));
  expect(fab()).toHaveAttribute("aria-expanded", "true");
  fireEvent.mouseDown(document.body);
  expect(fab()).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(fab());
  fireEvent.click(fab());
  expect(fab()).toHaveAttribute("aria-expanded", "false");
});

it.each([
  ["Lost n found", "/lost-found"],
  ["Post about your pet", "/community?new=1"],
])("%s opens %s", (label, path) => {
  show();
  pick(label);
  expect(currentLocation()).toBe(path);
});

it("Add your pet checks the pet limit first", async () => {
  show();
  pick("Add your pet");
  await waitFor(() => expect(currentLocation()).toBe("/add-pet/capture"));
});

it("at the pet limit, or if the count fails, it stays put", async () => {
  getCurrentUserPetCount.mockResolvedValueOnce(1000).mockRejectedValueOnce(new Error("down"));
  show();
  pick("Add your pet");
  await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(PET_LIMIT_MESSAGE));
  pick("Add your pet");
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't check how many pets you have. Please try again."));
  expect(screen.queryByTestId("location")).toBeNull();
});

describe("guests sign in first", () => {
  beforeEach(() => {
    auth.currentUser = null;
  });

  it("the chosen action waits for the profile sync (popup closing), then continues", async () => {
    signedIn(false);
    const { rerender } = show();
    pick("Add your pet");
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
    expect(fab()).toHaveAttribute("aria-expanded", "false");
    signedIn(true);
    auth.currentUser = { uid: "u1" };
    rerender(<FloatingQuickActions />); // AuthContext has the Firebase user; the popup is still syncing the profile
    expect(getCurrentUserPetCount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" })); // the popup closes itself after the sync
    await waitFor(() => expect(currentLocation()).toBe("/add-pet/capture"));
    expect(getCurrentUserPetCount).toHaveBeenCalledTimes(1);
  });

  it("when AuthContext gets the user only after the popup closed, the action still continues", () => {
    signedIn(false);
    const { rerender } = show();
    pick("Lost n found");
    auth.currentUser = { uid: "u1" };
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    signedIn(true);
    rerender(<FloatingQuickActions />);
    expect(currentLocation()).toBe("/lost-found");
  });

  it("dismissing the sign-in forgets the action", () => {
    signedIn(false);
    const { rerender } = show();
    pick("Post about your pet");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    signedIn(true);
    rerender(<FloatingQuickActions />);
    expect(screen.queryByTestId("location")).toBeNull();
  });
});
