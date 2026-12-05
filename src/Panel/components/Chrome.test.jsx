// Dashboard chrome: header (menu toggle, account menu), sidebar (role-based nav, narrow toggle), nav groups, footer and
// the sidebar store.
import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Provider } from "react-redux";
import { createStore } from "redux";
import { CNavGroup, CNavItem, CSidebarNav } from "@coreui/react";
import { toast } from "react-toastify";
import AppHeader from "./AppHeader";
import AppSidebar from "./AppSidebar";
import AppFooter from "./AppFooter";
import { AppSidebarNav } from "./AppSidebarNav";
import { _Logout } from "../../utils/Functions/Authentication/_Logout";
import { loggedInUser } from "../../utils/Functions/Users/loggedInUser";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";

jest.mock("react-toastify", () => require("../pages/PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Authentication/_Logout", () => ({ _Logout: jest.fn() }));
jest.mock("../../utils/Functions/Users/loggedInUser", () => ({ loggedInUser: jest.fn() }));
jest.mock("simplebar-react", () => ({ children }) => <div>{children}</div>);
jest.mock("simplebar/dist/simplebar.min.css", () => ({}));

const reducer = (state = { sidebarShow: true }, { type, ...rest }) => (type === "set" ? { ...state, ...rest } : state);
const withStore = (element, { url = "/dashboard", state } = {}) => {
  const store = createStore(reducer, state);
  return { store, ...renderRoute(<Provider store={store}>{element}</Provider>, { url, path: url }) };
};
const avatar = () => screen.getByRole("button", { name: "Account menu" }).querySelector("img"); // eslint-disable-line testing-library/no-node-access
const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));

describe("header", () => {
  it("toggles the sidebar and links home to the dashboard", async () => {
    loggedInUser.mockResolvedValue(null);
    const { store } = withStore(<AppHeader />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Hide menu" }));
    expect(store.getState().sidebarShow).toBe(false);
    expect(screen.getByRole("button", { name: "Show menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
  });

  it.each([
    [{ profilePhoto: "https://cdn/legacy.jpg" }, "https://cdn/legacy.jpg"],
    [{ profilePhoto: { url: "https://cdn/p.jpg" } }, "https://cdn/p.jpg"],
    [{ photos: [{ url: "https://cdn/a.jpg" }, { url: "https://cdn/me.jpg", isProfile: true }] }, "https://cdn/me.jpg"],
    [{ photos: [{ url: "https://cdn/first.jpg" }] }, "https://cdn/first.jpg"],
  ])("the avatar uses the admin's profile photo (%#)", async (user, src) => {
    loggedInUser.mockResolvedValue(user);
    withStore(<AppHeader />);
    await settle();
    expect(avatar()).toHaveAttribute("src", src);
  });

  it("with no usable photo the avatar is the default image", async () => {
    loggedInUser.mockResolvedValue({ photos: [null, { url: "https://cdn/a.jpg" }] }); // first photo missing
    withStore(<AppHeader />);
    await settle();
    expect(avatar().getAttribute("src")).not.toMatch(/^https:/);
  });

  it("keeps the default avatar if the profile can't be read, and ignores a late reply after unmount", async () => {
    loggedInUser.mockRejectedValueOnce(new Error("offline"));
    const { unmount } = withStore(<AppHeader />);
    await settle();
    expect(avatar().getAttribute("src")).not.toMatch(/^https:/);
    unmount();
    let reply;
    loggedInUser.mockReturnValueOnce(new Promise((r) => (reply = r)));
    const again = withStore(<AppHeader />);
    again.unmount();
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => reply({ profilePhoto: "https://cdn/late.jpg" }));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("logs out to the home page, or says why it couldn't", async () => {
    loggedInUser.mockResolvedValue(null);
    _Logout.mockRejectedValueOnce(new Error("Network down")).mockResolvedValueOnce();
    withStore(<AppHeader />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(await screen.findByRole("button", { name: "LogOut" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't sign you out: Network down"));
    fireEvent.click(screen.getByRole("button", { name: "LogOut" }));
    await waitFor(() => expect(currentLocation()).toBe("/home"));
  });
});

describe("sidebar", () => {
  it("shows the admin nav and narrows / expands", () => {
    const { store } = withStore(<AppSidebar role="admin" />);
    expect(screen.getByRole("link", { name: "Vets" })).toHaveAttribute("href", "/dashboard/all-vets");
    fireEvent.click(screen.getByRole("button", { name: "Narrow sidebar" }));
    expect(store.getState().sidebarUnfoldable).toBe(true);
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("agents only see pet-services work", () => {
    withStore(<AppSidebar role="agent" />);
    expect(screen.getByRole("link", { name: "Work queue" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Vets" })).toBeNull();
  });
});

describe("nav groups", () => {
  const ITEMS = [
    { component: CNavItem, name: "Home", to: "/dashboard", badge: { color: "info", text: "NEW" } },
    { component: CNavItem, name: "External", href: "https://example.org" },
    {
      component: CNavGroup,
      name: "Bookings",
      to: "/dashboard/bookings",
      items: [
        { component: CNavItem, name: "All bookings", to: "/dashboard/bookings/all" },
        { component: CNavGroup, name: "Nested", to: "/dashboard/bookings/nested", items: [{ component: CNavItem, name: "Deep", to: "/dashboard/bookings/nested/deep" }] },
      ],
    },
  ];

  // In the app the nav sits inside CSidebarNav, which provides the group open/close context.
  const renderNav = (url) => renderRoute(<CSidebarNav><AppSidebarNav items={ITEMS} /></CSidebarNav>, { url, path: "*" });

  it("renders links with badges, and groups open for the current route", () => {
    renderNav("/dashboard/bookings/all");
    expect(screen.getByText("NEW")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "External" })).toHaveAttribute("href", "https://example.org");
    expect(screen.getByRole("link", { name: "All bookings" })).toHaveAttribute("href", "/dashboard/bookings/all");
    expect(screen.getByRole("button", { name: "Bookings" })).toHaveAttribute("tabindex", "0");
  });

  it("group togglers work from the keyboard", () => {
    renderNav("/dashboard");
    const toggler = screen.getByRole("button", { name: "Bookings" });
    const clicks = jest.fn();
    toggler.addEventListener("click", clicks);
    fireEvent.keyDown(toggler, { key: "Enter" });
    fireEvent.keyDown(toggler, { key: " " });
    fireEvent.keyDown(toggler, { key: "Tab" });
    expect(clicks).toHaveBeenCalledTimes(2);
  });
});

it("footer links home", () => {
  renderRoute(<AppFooter />, { url: "/dashboard", path: "*" });
  expect(screen.getByRole("link", { name: "Milo" })).toHaveAttribute("href", "/");
});

describe("sidebar store", () => {
  const load = () => {
    let store;
    jest.isolateModules(() => {
      store = require("../store").default;
    });
    return store;
  };
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it("starts docked open on wide screens and closed on narrow ones", () => {
    window.matchMedia = jest.fn(() => ({ matches: true }));
    expect(load().getState().sidebarShow).toBe(true);
    window.matchMedia = jest.fn(() => ({ matches: false }));
    expect(load().getState().sidebarShow).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith("(min-width: 992px)");
  });

  it("without matchMedia it starts open; 'set' merges and other actions are ignored", () => {
    window.matchMedia = undefined;
    const store = load();
    expect(store.getState().sidebarShow).toBe(true);
    store.dispatch({ type: "set", sidebarUnfoldable: true });
    store.dispatch({ type: "other", sidebarShow: false });
    expect(store.getState()).toEqual({ sidebarShow: true, sidebarUnfoldable: true });
  });
});
