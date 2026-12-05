import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Notifications, formatRelativeTime } from "./Notifications";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationsContext";
import { deleteNotification, fetchNotificationInbox, markAllNotificationsRead, markNotificationRead } from "../../utils/Functions/Notifications/notificationsApi";
import { toast } from "react-toastify";
import { currentLocation, currentLocationState, renderRoute } from "../../testSupport/renderRoute";
import { containerOf } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../contexts/NotificationsContext", () => ({ useNotifications: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../utils/Functions/Notifications/notificationsApi", () => ({
  NOTIFICATION_CATEGORIES: ["chat", "bookings", "social", "alerts", "updates"],
  fetchNotificationInbox: jest.fn(),
  markNotificationRead: jest.fn(),
  markAllNotificationsRead: jest.fn(),
  deleteNotification: jest.fn(),
}));

const item = (id, over = {}) => ({ notificationId: id, title: `Title ${id}`, body: `Body ${id}`, category: "bookings", isRead: false, createdAt: Date.now() - 5 * 60000, ...over });
const page = (items, { unreadCount = 1, hasMore = false } = {}) => ({ items, unreadCount, hasMore });
let setUnreadCount;

const open = () => renderRoute(<Notifications />, { url: "/notifications" });
const card = (title) => containerOf(screen.getByRole("heading", { name: title }), ".nt-item");
const lastInboxQuery = () => fetchNotificationInbox.mock.calls[fetchNotificationInbox.mock.calls.length - 1][0];

beforeEach(() => {
  setUnreadCount = jest.fn();
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  useNotifications.mockReturnValue({ unreadCount: 2, setUnreadCount });
  fetchNotificationInbox.mockResolvedValue(page([item("n1"), item("n2", { isRead: true, title: "", body: "" })], { unreadCount: 1 }));
});

describe("formatRelativeTime", () => {
  const now = Date.UTC(2026, 11, 3, 12);
  it("relative buckets, then a date", () => {
    expect(formatRelativeTime(now - 10_000, now)).toBe("just now");
    expect(formatRelativeTime(now - 5 * 60000, now)).toBe("5 min ago");
    expect(formatRelativeTime(now - 3 * 3600000, now)).toBe("3 h ago");
    expect(formatRelativeTime(now - 24 * 3600000, now)).toBe("1 day ago");
    expect(formatRelativeTime(new Date(now - 3 * 86400000).toISOString(), now)).toBe("3 days ago");
    expect(formatRelativeTime(now - 30 * 86400000, now)).toMatch(/2026/);
    expect(formatRelativeTime("", now)).toBe("");
    expect(formatRelativeTime("garbage", now)).toBe("");
  });
});

describe("Notifications page", () => {
  it("guests are sent to sign in and nothing loads", () => {
    useAuth.mockReturnValue({ currentUser: null });
    open();
    expect(currentLocation()).toMatch(/^\/home/);
    expect(fetchNotificationInbox).not.toHaveBeenCalled();
  });

  it("lists the inbox and syncs the unread badge", async () => {
    open();
    expect(await screen.findByText("Title n1")).toBeInTheDocument();
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Milo" })).toBeInTheDocument(); // untitled item
    expect(within(card("Title n1")).getByText("bookings · 5 min ago")).toBeInTheDocument();
    expect(lastInboxQuery()).toEqual({ pageNo: 0, pageSize: 20, category: undefined, unreadOnly: false });
    expect(setUnreadCount).toHaveBeenCalledWith(1);
  });

  it("empty states, and the caught-up banner", async () => {
    useNotifications.mockReturnValue({ unreadCount: 0, setUnreadCount });
    fetchNotificationInbox.mockResolvedValue(page([], { unreadCount: 0 }));
    open();
    expect(await screen.findByText("No notifications yet.")).toBeInTheDocument();
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Unread only"));
    expect(await screen.findByText("No unread notifications.")).toBeInTheDocument();
    expect(lastInboxQuery().unreadOnly).toBe(true);
  });

  it("category tabs filter the inbox", async () => {
    open();
    await screen.findByText("Title n1");
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));
    await waitFor(() => expect(lastInboxQuery().category).toBe("chat"));
    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute("aria-selected", "true");
  });

  it("opening an unread item marks it read and follows its deep link", async () => {
    fetchNotificationInbox.mockResolvedValue(page([item("n1", { initialPageName: "petProfile", parameterData: '{"petId":"p1"}' })]));
    markNotificationRead.mockResolvedValue(0);
    open();
    fireEvent.click(await screen.findByText("Title n1"));
    await waitFor(() => expect(currentLocation()).toBe("/pet/p1"));
    expect(currentLocationState()).toEqual({ readOnly: true, source: "notification" });
    expect(markNotificationRead).toHaveBeenCalledWith({ notificationId: "n1" });
    expect(setUnreadCount).toHaveBeenLastCalledWith(0);
  });

  it("read items without a web page stay put; mark-read failures don't block", async () => {
    fetchNotificationInbox.mockResolvedValue(page([item("n1", { initialPageName: "chat" }), item("n2", { isRead: true, initialPageName: "chat" })]));
    markNotificationRead.mockRejectedValue(new Error("offline"));
    open();
    fireEvent.keyDown(await screen.findByText("Title n1"), { key: "Enter" });
    await waitFor(() => expect(card("Title n1")).not.toHaveClass("unread"));
    fireEvent.click(screen.getByText("Title n2"));
    expect(markNotificationRead).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Title n2")).toBeInTheDocument();
  });

  it("delete removes the item; a failure puts it back", async () => {
    deleteNotification.mockResolvedValueOnce(0).mockRejectedValueOnce(new Error("Not yours"));
    open();
    await screen.findByText("Title n1");
    fireEvent.click(within(card("Title n1")).getByRole("button", { name: "Delete notification" }));
    await waitFor(() => expect(screen.queryByText("Title n1")).toBeNull());
    expect(deleteNotification).toHaveBeenCalledWith("n1");
    fireEvent.click(within(card("Milo")).getByRole("button", { name: "Delete notification" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not yours"));
    expect(screen.getByRole("heading", { name: "Milo" })).toBeInTheDocument();
  });

  it("mark all read: only when something is unread; clears the unread-only view", async () => {
    markAllNotificationsRead.mockResolvedValue(0);
    open();
    await screen.findByText("Title n1");
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(card("Title n1")).not.toHaveClass("unread"));
    expect(markAllNotificationsRead).toHaveBeenCalledWith(undefined);
    expect(screen.getByRole("button", { name: "Mark all read" })).toBeDisabled();

    fireEvent.click(screen.getByRole("tab", { name: "Alerts" }));
    fireEvent.click(screen.getByLabelText("Unread only"));
    await waitFor(() => expect(lastInboxQuery()).toMatchObject({ category: "alerts", unreadOnly: true }));
    await screen.findByText("Title n1");
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    expect(await screen.findByText("No unread notifications.")).toBeInTheDocument();
    expect(markAllNotificationsRead).toHaveBeenLastCalledWith("alerts");
  });

  it("mark all read failure is reported", async () => {
    markAllNotificationsRead.mockRejectedValue(new Error("down"));
    open();
    await screen.findByText("Title n1");
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("down"));
  });

  it("load more appends the next page without duplicates", async () => {
    fetchNotificationInbox
      .mockResolvedValueOnce(page([item("n1")], { hasMore: true }))
      .mockResolvedValueOnce(page([item("n1"), item("n3")], { hasMore: false }));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Title n3")).toBeInTheDocument();
    expect(screen.getAllByText("Title n1")).toHaveLength(1);
    expect(lastInboxQuery().pageNo).toBe(1);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("load errors are reported", async () => {
    fetchNotificationInbox.mockRejectedValueOnce(new Error("Inbox down"));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Inbox down"));
    fetchNotificationInbox.mockResolvedValueOnce(page([item("n1")], { hasMore: true })).mockRejectedValueOnce(new Error("Page 2 down"));
    fireEvent.click(screen.getByRole("tab", { name: "Social" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Page 2 down"));
  });
});
