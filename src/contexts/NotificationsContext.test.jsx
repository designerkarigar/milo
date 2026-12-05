import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import { NotificationsProvider, useNotifications } from "./NotificationsContext";
import { NotificationBell } from "../components/NotificationBell/NotificationBell";
import { useAuth } from "./AuthContext";
import { fetchUnreadNotificationCount } from "../utils/Functions/Notifications/notificationsApi";
import { currentLocation, currentLocationState, renderRoute } from "../testSupport/renderRoute";

jest.mock("./AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("react-toastify", () => ({ toast: { info: jest.fn() } }));
jest.mock("../utils/Functions/Notifications/notificationsApi", () => ({ fetchUnreadNotificationCount: jest.fn() }));
// The real module pulls in Firebase messaging; only the event name is needed here.
jest.mock("../utils/Functions/Notifications/browserFcmRegistration", () => ({ FOREGROUND_NOTIFICATION_EVENT: "milo:foreground-notification" }));

let ctx;
const Probe = () => {
  ctx = useNotifications();
  return <NotificationBell />;
};
const mount = () => renderRoute(<NotificationsProvider><Probe /></NotificationsProvider>, { url: "/home" });
const bell = () => screen.getByRole("link", { name: /^Notifications/ });
// Dispatch a foreground push and let the badge refresh it triggers settle.
const push = (detail) =>
  act(async () => {
    window.dispatchEvent(new CustomEvent("milo:foreground-notification", { detail }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const setVisibility = (state) => Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
const signedIn = (yes = true) => useAuth.mockReturnValue({ currentUser: yes ? { uid: "u1" } : null });

beforeEach(() => {
  signedIn();
  setVisibility("visible");
  fetchUnreadNotificationCount.mockResolvedValue(3);
});

it("guests have no badge and nothing is fetched", () => {
  signedIn(false);
  mount();
  expect(bell()).toHaveAccessibleName("Notifications");
  expect(bell()).toHaveAttribute("href", "/notifications");
  expect(fetchUnreadNotificationCount).not.toHaveBeenCalled();
});

it("members see their unread count, capped at 99+", async () => {
  mount();
  await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications, 3 unread"));
  expect(screen.getByText("3")).toBeInTheDocument();
  act(() => ctx.setUnreadCount(150));
  expect(screen.getByText("99+")).toBeInTheDocument();
  act(() => ctx.setUnreadCount(0));
  expect(bell()).toHaveAccessibleName("Notifications");
});

it("a failed refresh keeps the last known count", async () => {
  mount();
  await screen.findByText("3");
  fetchUnreadNotificationCount.mockRejectedValue(new Error("down"));
  await act(() => ctx.refreshUnreadCount());
  expect(screen.getByText("3")).toBeInTheDocument();
});

it("refreshes when the tab becomes visible again, not while hidden", async () => {
  mount();
  await screen.findByText("3");
  fetchUnreadNotificationCount.mockResolvedValue(5);
  setVisibility("hidden");
  fireEvent(document, new Event("visibilitychange"));
  expect(fetchUnreadNotificationCount).toHaveBeenCalledTimes(1);
  setVisibility("visible");
  fireEvent(document, new Event("visibilitychange"));
  expect(await screen.findByText("5")).toBeInTheDocument();
});

it("polls every two minutes while signed in", async () => {
  jest.useFakeTimers();
  try {
    mount();
    await act(() => Promise.resolve());
    expect(fetchUnreadNotificationCount).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(120000));
    expect(fetchUnreadNotificationCount).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

describe("foreground pushes", () => {
  const shown = () => {
    const [content, options] = toast.info.mock.calls[toast.info.mock.calls.length - 1];
    return { content, options };
  };

  it("are toasted, refresh the badge, and open their page when clicked", async () => {
    mount();
    await screen.findByText("3");
    fetchUnreadNotificationCount.mockResolvedValue(4);
    await push({ notification: { title: "New match!", body: "Bruno likes Coco" }, data: { initialPageName: "petProfile", parameterData: '{"petId":"p 1"}' } });
    expect(await screen.findByText("4")).toBeInTheDocument();
    const { content, options } = shown();
    render(content);
    expect(screen.getByText("New match!")).toBeInTheDocument();
    expect(screen.getByText("Bruno likes Coco")).toBeInTheDocument();
    act(() => options.onClick());
    expect(currentLocation()).toBe("/pet/p%201");
    expect(currentLocationState()).toEqual({ readOnly: true, source: "notification" });
  });

  it("data-only pushes use the data's text; unknown pages open the inbox", async () => {
    mount();
    await screen.findByText("3");
    await push({ data: { title: "Reminder", body: "Vet visit tomorrow", initialPageName: "chat" } });
    const { content, options } = shown();
    render(content);
    expect(screen.getByText("Reminder")).toBeInTheDocument();
    expect(screen.getByText("Vet visit tomorrow")).toBeInTheDocument();
    act(() => options.onClick());
    expect(currentLocation()).toBe("/notifications");
  });

  it("an empty push still shows a Milo toast", async () => {
    mount();
    await screen.findByText("3");
    await push(undefined);
    render(shown().content);
    expect(screen.getByText("Milo")).toBeInTheDocument();
  });

  it("are ignored after sign-out", async () => {
    const { rerender } = mount();
    await screen.findByText("3");
    signedIn(false);
    rerender(<NotificationsProvider><Probe /></NotificationsProvider>);
    await waitFor(() => expect(bell()).toHaveAccessibleName("Notifications"));
    await push({ notification: { title: "Late" } });
    expect(toast.info).not.toHaveBeenCalled();
  });
});

it("listeners are removed on unmount", async () => {
  const { unmount } = mount();
  await screen.findByText("3");
  unmount();
  await push({ notification: { title: "After" } });
  fireEvent(document, new Event("visibilitychange"));
  expect(toast.info).not.toHaveBeenCalled();
  expect(fetchUnreadNotificationCount).toHaveBeenCalledTimes(1);
});

it("outside a provider the badge is empty and the setters are harmless", () => {
  render(<Probe />);
  expect(bell()).toHaveAccessibleName("Notifications");
  expect(() => {
    ctx.setUnreadCount(5);
    ctx.refreshUnreadCount();
  }).not.toThrow();
});

it("the bell passes clicks through (the mobile menu closes itself)", () => {
  const onClick = jest.fn();
  signedIn(false);
  renderRoute(<NotificationBell variant="light" onClick={onClick} />, { url: "/home" });
  fireEvent.click(bell());
  expect(onClick).toHaveBeenCalledTimes(1);
});
