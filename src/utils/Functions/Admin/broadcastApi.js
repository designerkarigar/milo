import { apiClient, apiErrorMessage, responseBody } from "../Api/apiClient";

/**
 * Admin notification console → POST /notifications/trigger (admin-only, template-driven; the engine stores an inbox
 * entry per user and pushes via FCM). Only broadcast templates are offered here; the app opens them on its
 * notifications page. A missing `refId` makes the engine generate a unique notification id.
 */
export const BROADCAST_TEMPLATES = [
  { key: "GENERAL_ANNOUNCEMENT", label: "Announcement", defaultTitle: "Milo" },
  { key: "SERVICE_UPDATE", label: "Service update", defaultTitle: "Service update" },
];

/** Backend NOTIFICATION_AUDIENCE_TYPES offered on web (GROUP/TOPIC need FCM topic management — not exposed). */
export const AUDIENCES = {
  ALL: { label: "Everyone" },
  USER: { label: "One user" },
  USERS: { label: "Several users" },
};

export const MAX_TITLE = 65;
export const MAX_BODY = 240;

const parseUserNames = (text) => [...new Set(String(text || "").split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];

export const validateBroadcast = (form) => {
  const errors = {};
  if (!BROADCAST_TEMPLATES.some((t) => t.key === form.templateKey)) errors.templateKey = "Choose a type.";
  if (!AUDIENCES[form.audience]) errors.audience = "Choose who receives it.";
  if (form.audience === "USER" && parseUserNames(form.userNames).length !== 1) errors.userNames = "Enter exactly one userName.";
  if (form.audience === "USERS" && parseUserNames(form.userNames).length < 1) errors.userNames = "Enter at least one userName.";
  if (!String(form.title || "").trim()) errors.title = "Required.";
  else if (form.title.trim().length > MAX_TITLE) errors.title = `Up to ${MAX_TITLE} characters.`;
  if (!String(form.body || "").trim()) errors.body = "Required.";
  else if (form.body.trim().length > MAX_BODY) errors.body = `Up to ${MAX_BODY} characters.`;
  if (String(form.imageUrl || "").trim() && !/^https:\/\//i.test(form.imageUrl.trim())) errors.imageUrl = "Must be an https:// URL.";
  return errors;
};

export const buildTriggerBody = (form) => {
  const users = parseUserNames(form.userNames);
  const recipients = form.audience === "ALL" ? { type: "ALL" } : form.audience === "USER" ? { type: "USER", userName: users[0] } : { type: "USERS", userNames: users };
  const overrides = { title: form.title.trim(), body: form.body.trim() };
  if (String(form.imageUrl || "").trim()) overrides.imageUrl = form.imageUrl.trim();
  return { templateKey: form.templateKey, recipients, overrides };
};

/** Human summary of the engine result ({ status, results: { PUSH: { status, delivery, created, duplicates } } }). */
export const summarizeResult = (body) => {
  const push = body?.result?.results?.PUSH || {};
  const delivery = push.delivery || {};
  const parts = [];
  if (Number.isFinite(push.created)) parts.push(`${push.created} inbox entr${push.created === 1 ? "y" : "ies"}`);
  if (Number.isFinite(delivery.successCount)) parts.push(`${delivery.successCount} device(s) reached`);
  if (Number.isFinite(delivery.failureCount) && delivery.failureCount) parts.push(`${delivery.failureCount} failed`);
  if (push.duplicates) parts.push(`${push.duplicates} already notified`);
  if (!parts.length && push.status) parts.push(String(push.status).toLowerCase().replace(/_/g, " "));
  if (!parts.length && delivery.message) parts.push(delivery.message);
  return parts.join(" · ") || "Sent.";
};

/**
 * Admin: run the booking-reminder scan now (POST /notifications/runBookingReminders) instead of waiting for the
 * scheduled job. Idempotent — bookings already reminded aren't notified again. Returns { scanned, due, notified }.
 */
export const runBookingRemindersNow = async () => {
  try {
    const response = await apiClient.post("/notifications/runBookingReminders");
    const body = responseBody(response);
    if (body?.status === "error") throw new Error(body.message || "Booking reminders couldn't be run.");
    return { scanned: Number(body?.scanned) || 0, due: Number(body?.due) || 0, notified: Number(body?.notified) || 0 };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "Booking reminders couldn't be run."));
  }
};

export const sendBroadcast = async (form) => {
  try {
    const response = await apiClient.post("/notifications/trigger", buildTriggerBody(form));
    const body = responseBody(response);
    if (body?.status === "error") throw new Error(body.message || body?.result?.error || "The notification wasn't sent.");
    return { body, summary: summarizeResult(body) };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "The notification wasn't sent."));
  }
};
