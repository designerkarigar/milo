import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useLocation } from "react-router-dom";
import { Navbar } from "./Navbar";
import { useAuth } from "../../contexts/AuthContext";
import { auth } from "../../firebase";
import { containerOf, nonListItemChildren } from "../../testSupport/dom";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../firebase", () => ({ auth: { currentUser: null } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../LoginModal", () => ({
  LoginModal: ({ isOpen, onClose, notice }) =>
    isOpen ? (
      <div role="dialog" aria-label="Sign in">
        {notice ? <p>{notice}</p> : null}
        <button type="button" onClick={onClose}>
          Dismiss
        </button>
      </div>
    ) : null,
}));

// The mobile menu (burger, slide-down list) is CSS-hidden at jsdom's desktop width, and hidden elements have no
// accessible name, so it is queried by aria-label / text instead of role + name.
// Shows the URL the navbar itself is on (search params change without leaving the route).
const Here = () => {
  const { pathname, search } = useLocation();
  return <output aria-label="Current URL">{pathname + search}</output>;
};
const open = (url = "/home") => renderRoute(<><Navbar /><Here /></>, { url, path: "/home" });
const here = () => screen.getByRole("status", { name: "Current URL" }).textContent;
const signOut = jest.fn();
const member = (user = { uid: "u1", email: "asha@x.org" }) => useAuth.mockReturnValue({ currentUser: user, signOut });
const guest = () => useAuth.mockReturnValue({ currentUser: null, signOut });
const mobileMenu = () => containerOf(screen.getByLabelText("Close menu"), ".res-navbar");
const header = () => containerOf(screen.getByRole("link", { name: "Go to home page" }), "header");

beforeEach(() => {
  localStorage.clear();
  auth.currentUser = null;
  guest();
  signOut.mockResolvedValue(undefined);
});

describe("guests", () => {
  it("see the public links and a Login button that opens the sign-in popup", () => {
    open();
    ["Home", "Lost & Found", "Events", "Blogs", "Marketplace", "Vets", "Rescue Activists"].forEach((name) =>
      expect(screen.getAllByText(name)[0]).toHaveAttribute("href")
    );
    expect(screen.queryByRole("link", { name: "Community" })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Notifications/ })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]);
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the mobile Login button closes the menu and opens the popup", () => {
    open();
    fireEvent.click(screen.getByLabelText("Open menu"));
    expect(mobileMenu()).toHaveClass("visible");
    fireEvent.click(screen.getAllByText("Login")[1]);
    expect(mobileMenu()).not.toHaveClass("visible");
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("members", () => {
  it("see member links, the bell, and an avatar with their initial", () => {
    localStorage.setItem("username", "zara@x.org");
    member();
    open();
    expect(screen.getAllByText("Community")).toHaveLength(2);
    expect(screen.getAllByText("Search")).toHaveLength(2);
    expect(screen.getAllByLabelText(/^Notifications/)).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Login" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Open profile menu" })[0]).toHaveTextContent("Z");
  });

  it.each([
    [{ uid: "u1", displayName: "asha" }, "A"],
    [{ uid: "u1", email: "bob@x.org" }, "B"],
    [{ uid: "u1" }, "U"],
    [{ uid: "u1", displayName: "  " }, "U"],
  ])("the initial falls back through name, email and 'User' (%j)", (user, initial) => {
    member(user);
    open();
    expect(screen.getAllByRole("button", { name: "Open profile menu" })[0]).toHaveTextContent(initial);
  });

  it("the profile menu toggles and closes on a click outside it", () => {
    member();
    open();
    const avatar = screen.getAllByRole("button", { name: "Open profile menu" })[0];
    fireEvent.click(avatar);
    const menu = containerOf(screen.getAllByRole("link", { name: "My Listings" })[0], ".user-menu");
    ["My Profile", "My Pets", "My Bookings", "Registration & Insurance", "My Favourites", "Delete Account"].forEach((name) =>
      expect(within(menu).getByRole("link", { name })).toBeInTheDocument()
    );
    fireEvent.mouseDown(within(menu).getByRole("link", { name: "My Pets" }));
    expect(menu).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("link", { name: "My Listings" })).toBeNull();
    fireEvent.click(avatar);
    fireEvent.click(avatar);
    expect(screen.queryByRole("link", { name: "My Listings" })).toBeNull();
  });

  it("logout signs out and reloads home", async () => {
    const real = window.location;
    delete window.location;
    window.location = { ...real, href: "/my-pets" };
    try {
      member();
      open();
      fireEvent.click(screen.getAllByRole("button", { name: "Open profile menu" })[0]);
      fireEvent.click(screen.getByRole("button", { name: "Logout" }));
      await waitFor(() => expect(window.location.href).toBe("/home"));
      expect(signOut).toHaveBeenCalledTimes(1);
    } finally {
      window.location = real;
    }
  });

  it("a failed sign-out is logged and leaves the page alone", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    signOut.mockRejectedValue(new Error("offline"));
    member();
    open();
    fireEvent.click(screen.getAllByRole("button", { name: "Open profile menu" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    await waitFor(() => expect(errors).toHaveBeenCalledWith("Error signing out:", expect.any(Error)));
    errors.mockRestore();
  });

  it("the mobile menu has its own profile view", () => {
    member();
    open();
    fireEvent.click(screen.getByLabelText("Open menu"));
    fireEvent.click(screen.getAllByLabelText("Open profile menu")[1]);
    const view = containerOf(screen.getByText("<-"), ".res-profile-view");
    expect(within(view).getByText("My Favourites")).toBeInTheDocument();
    fireEvent.click(screen.getByText("<-"));
    expect(screen.queryByText("<-")).toBeNull();

    fireEvent.click(screen.getAllByLabelText("Open profile menu")[1]);
    fireEvent.click(within(containerOf(screen.getByText("<-"), ".res-profile-view")).getByText("My Pets"));
    expect(mobileMenu()).not.toHaveClass("visible");
    expect(screen.queryByText("<-")).toBeNull(); // closing the menu also leaves the profile view
  });
});

describe("menu markup", () => {
  // Screen readers announce "list, N items" and let users jump between items only when every child of a <ul> is an <li>.
  it.each([
    ["guests", guest],
    ["members", () => member()],
  ])("every menu list holds only <li> items (%s)", (_who, signIn) => {
    signIn();
    open();
    const lists = screen.getAllByRole("list", { hidden: true });
    expect(lists.length).toBeGreaterThanOrEqual(3); // desktop bar, Services drop-down, mobile list
    lists.forEach((list) => expect(nonListItemChildren(list)).toEqual([]));
  });

  it("the mobile profile view's list is valid too", () => {
    member();
    open();
    fireEvent.click(within(mobileMenu()).getByLabelText("Open profile menu"));
    const list = containerOf(within(mobileMenu()).getByText("My Profile"), "ul");
    expect(nonListItemChildren(list)).toEqual([]);
    expect(within(list).getAllByRole("listitem", { hidden: true })).toHaveLength(8); // 7 profile links + Logout
  });
});

describe("header on scroll", () => {
  const scrollTo = (y) => {
    Object.defineProperty(window, "scrollY", { configurable: true, writable: true, value: y });
    fireEvent.scroll(window);
  };
  afterEach(() => scrollTo(0));

  it("hides while scrolling down and returns on scroll up", () => {
    open();
    scrollTo(200);
    expect(header()).toHaveClass("hidden");
    scrollTo(120);
    expect(header()).not.toHaveClass("hidden");
  });

  it("stops listening when the navbar unmounts", () => {
    const remove = jest.spyOn(window, "removeEventListener");
    open().unmount();
    expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function));
    remove.mockRestore();
  });
});

describe("sign-in requested by a login-only page", () => {
  it("opens the popup explaining where the guest is headed", () => {
    open("/home?signin=1&next=%2Fmy-pets");
    expect(screen.getByRole("dialog", { name: "Sign in" })).toHaveTextContent(/^Sign in to continue to .+\.Dismiss$/);
  });

  it("dismissing it as a guest clears the request from the URL", () => {
    open("/home?signin=1&next=%2Fmy-pets");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(here()).toBe("/home");
  });

  it("when the popup closes itself after a successful sign-in, the return path is kept", () => {
    open("/home?signin=1&next=%2Fmy-pets");
    auth.currentUser = { uid: "u1" };
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(here()).toBe("/home?signin=1&next=%2Fmy-pets");
  });

  it("once signed in and the profile is synced (popup closed), the member is sent where they were going", () => {
    const { rerender } = open("/home?signin=1&next=%2Fmy-pets");
    member();
    auth.currentUser = { uid: "u1" };
    rerender(<><Navbar /><Here /></>); // AuthContext has the Firebase user, but the popup is still syncing the profile
    expect(here()).toBe("/home?signin=1&next=%2Fmy-pets");
    expect(screen.getByRole("dialog", { name: "Sign in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" })); // the popup closes itself after the sync
    expect(currentLocation()).toBe("/my-pets");
  });

  it("when AuthContext gets the user only after the popup closed, the member is still sent on", () => {
    const { rerender } = open("/home?signin=1&next=%2Fmy-pets");
    auth.currentUser = { uid: "u1" };
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    member();
    rerender(<><Navbar /><Here /></>);
    expect(currentLocation()).toBe("/my-pets");
  });

  it("without a safe return path the request is just cleared", () => {
    member();
    open("/home?signin=1&next=https%3A%2F%2Fevil.example");
    expect(here()).toBe("/home");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
