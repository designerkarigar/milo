import {
  deleteNotification,
  fetchNotificationInbox,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  unregisterNotificationDevice,
} from "./notificationsApi";
import { notificationTarget, parseParameterData } from "./notificationRoutes";
import { apiClient } from "../Api/apiClient";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());

beforeEach(() => jest.clearAllMocks());

describe("inbox API (POST /notifications/{action})", () => {
  it("inbox page: defaults, optional filters, safe counts", async () => {
    apiClient.post.mockResolvedValue(okResponse([{ id: "n1" }], { unreadCount: "3", paginationInfo: { hasMore: 1 } }));
    await expect(fetchNotificationInbox()).resolves.toEqual({ items: [{ id: "n1" }], unreadCount: 3, hasMore: true });
    expect(apiClient.post).toHaveBeenCalledWith("/notifications/inbox", { pageNo: 0, pageSize: 20 });
    await fetchNotificationInbox({ pageNo: 2, pageSize: 5, category: "chat", unreadOnly: true });
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/inbox", { pageNo: 2, pageSize: 5, category: "chat", unreadOnly: true });
    apiClient.post.mockResolvedValue(okResponse(null, { unreadCount: -2 }));
    await expect(fetchNotificationInbox()).resolves.toEqual({ items: [], unreadCount: 0, hasMore: false });
    apiClient.post.mockResolvedValue({ data: null });
    await expect(fetchNotificationInbox()).resolves.toEqual({ items: [], unreadCount: 0, hasMore: false });
  });

  it("unread count, mark read (id or group), mark all, delete", async () => {
    apiClient.post.mockResolvedValue(okResponse(null, { unreadCount: 4 }));
    await expect(fetchUnreadNotificationCount()).resolves.toBe(4);
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/unreadCount", {});
    await markNotificationRead({ notificationId: "n1", groupKey: "ignored" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/markRead", { notificationId: "n1" });
    await markNotificationRead({ groupKey: "chat:c1" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/markRead", { groupKey: "chat:c1" });
    await markAllNotificationsRead("social");
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/markAllRead", { category: "social" });
    await markAllNotificationsRead();
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/markAllRead", {});
    await expect(deleteNotification("n1")).resolves.toBe(4);
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/delete", { notificationId: "n1" });
  });

  it("unregister sends only the ids given", async () => {
    apiClient.post.mockResolvedValue(okResponse(null));
    await unregisterNotificationDevice({ deviceId: "d1" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/unregisterDevice", { deviceId: "d1" });
    await unregisterNotificationDevice({ deviceId: "d1", tokenId: "t1" });
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/unregisterDevice", { deviceId: "d1", tokenId: "t1" });
    await unregisterNotificationDevice({});
    expect(apiClient.post).toHaveBeenLastCalledWith("/notifications/unregisterDevice", {});
  });

  it("API errors and HTTP errors become thrown messages", async () => {
    apiClient.post.mockResolvedValueOnce(errorResponse("Not yours"));
    await expect(deleteNotification("n1")).rejects.toThrow("Not yours");
    apiClient.post.mockResolvedValueOnce(errorResponse(""));
    await expect(markAllNotificationsRead()).rejects.toThrow("Could not mark notifications as read.");
    apiClient.post.mockRejectedValueOnce(httpError(500, {}, ""));
    await expect(fetchNotificationInbox()).rejects.toThrow("We couldn't load your notifications.");
  });
});

describe("notification deep links", () => {
  it("parses parameterData strings and objects; bad input is {}", () => {
    expect(parseParameterData('{"a":1}')).toEqual({ a: 1 });
    expect(parseParameterData({ b: 2 })).toEqual({ b: 2 });
    expect(parseParameterData("not json")).toEqual({});
    expect(parseParameterData("42")).toEqual({});
    expect(parseParameterData(null)).toEqual({});
  });

  it("maps every known page", () => {
    const t = (initialPageName, p) => notificationTarget({ initialPageName, parameterData: p && JSON.stringify(p) });
    expect(t("matchRequest")).toEqual({ path: "/match-making/requests" });
    expect(t("matches")).toEqual({ path: "/match-making/requests?tab=matches" });
    expect(t("petProfile", { petId: "p 1" })).toEqual({ path: "/pet/p%201", state: { readOnly: true, source: "notification" } });
    expect(t("petProfile", {})).toBeNull();
    expect(t("lostPetDetails")).toEqual({ path: "/lost-found" });
    expect(t("lostPetDetails", { reportUid: "r1" })).toEqual({ path: "/lost-found/r1" });
    expect(t("lostPetDetails", { reportUid: "r1", sightingId: "s1" })).toEqual({ path: "/lost-found/r1/sightings/s1" });
    expect(t("lostAndFound")).toEqual({ path: "/lost-found" });
    expect(t("lostAndFoundClaims")).toEqual({ path: "/lost-found/match-requests" });
    expect(t("bookingDetails", { recipientRole: "PROVIDER" })).toEqual({ path: "/provider-bookings" });
    expect(t("bookingDetails", { recipientRole: "customer" })).toEqual({ path: "/my-bookings" });
    expect(t("adoptionRequestDetails", { recipientRole: "owner" })).toEqual({ path: "/adoption-requests?tab=received" });
    expect(t("adoptionRequestDetails", { status: "pending" })).toEqual({ path: "/adoption-requests?tab=received" });
    expect(t("adoptionRequestDetails", { status: "APPROVED" })).toEqual({ path: "/adoption-requests" });
    expect(t("home")).toEqual({ path: "/home" });
    expect(t("petRegistrationDetails", { petId: "p 1", registrationId: "r1" })).toEqual({ path: "/pet-insurance/p%201?step=certificate" });
    expect(t("insuranceApplicationDetails", { petId: "p1", applicationId: "a1" })).toEqual({ path: "/pet-insurance/p1?step=insurance" });
    expect(t("insurancePolicyDetails", { petId: "p1", policyId: "x" })).toEqual({ path: "/pet-insurance/p1?step=policy" });
    expect(t("insurancePolicyDetails", {})).toEqual({ path: "/pet-insurance" });
  });

  it("pages the web doesn't have stay on the inbox", () => {
    expect(notificationTarget({ initialPageName: "chat" })).toBeNull();
    expect(notificationTarget(null)).toBeNull();
  });
});
