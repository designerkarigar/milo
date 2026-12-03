import { apiClient, apiErrorMessage, assertOk, responseBody } from "../Api/apiClient";

/** Inbox categories (backend NOTIFICATION_APP_CATEGORIES). */
export const NOTIFICATION_CATEGORIES = ["chat", "bookings", "social", "alerts", "updates"];

/**
 * All inbox actions are POST /notifications/{action}: the gateway route only exposes POST
 * (the backend accepts POST for every inbox action). Params go in the body.
 * HTTP-200 `status:"error"` replies become thrown Errors with the backend message.
 */
const post = async (action, body, fallbackMessage) => {
  try {
    const response = await apiClient.post(`/notifications/${action}`, body || {});
    assertOk(response, fallbackMessage);
    return responseBody(response) || {};
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallbackMessage));
  }
};

const toCount = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * One page of the signed-in user's inbox, newest first. `pageNo` is zero-based, `pageSize` ≤ 50.
 * @returns {{ items: object[], unreadCount: number, hasMore: boolean }}
 */
export const fetchNotificationInbox = async ({ pageNo = 0, pageSize = 20, category, unreadOnly = false } = {}) => {
  const body = { pageNo, pageSize };
  if (category) body.category = category;
  if (unreadOnly) body.unreadOnly = true;
  const res = await post("inbox", body, "We couldn't load your notifications.");
  return {
    items: Array.isArray(res.record) ? res.record : [],
    unreadCount: toCount(res.unreadCount),
    hasMore: Boolean(res.paginationInfo?.hasMore),
  };
};

export const fetchUnreadNotificationCount = async () =>
  toCount((await post("unreadCount", {}, "We couldn't load your notifications.")).unreadCount);

/** Mark one notification (by id) or a group (e.g. `chat:<chatId>`) as read. Returns the new unread count. */
export const markNotificationRead = async ({ notificationId, groupKey }) => {
  const body = notificationId ? { notificationId } : { groupKey };
  return toCount((await post("markRead", body, "Could not mark the notification as read.")).unreadCount);
};

/** Mark everything (or one category) as read. Returns the new unread count. */
export const markAllNotificationsRead = async (category) =>
  toCount((await post("markAllRead", category ? { category } : {}, "Could not mark notifications as read.")).unreadCount);

/** Soft-deletes one notification. Returns the new unread count. */
export const deleteNotification = async (notificationId) =>
  toCount((await post("delete", { notificationId }, "Could not delete the notification.")).unreadCount);

/** Stop pushes to this browser for the signed-in user (call before signing out). */
export const unregisterNotificationDevice = ({ deviceId, tokenId }) => {
  const body = {};
  if (deviceId) body.deviceId = deviceId;
  if (tokenId) body.tokenId = tokenId;
  return post("unregisterDevice", body, "Could not unregister this device.");
};
