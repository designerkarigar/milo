import { apiClient, apiErrorMessage, assertOk, isMissingGatewayRoute } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { fetchComments } from "../Zeals/zealsApi";

/**
 * Admin moderation of community posts (zeals). Image posts live in `static_zeal`, video reels in `video_zeal`.
 *
 * Preferred route: PUT /supervisorOperations/{staticZeal|videoZeal}/{action}?uid&comments — sets `verified` and
 * appends `{ action, comment, time, userName }` to the post's `comments` (audit trail + the reason the author sees).
 * The dev gateway has no /supervisorOperations resource (403 "Missing Authentication Token"), so we fall back to
 * PUT /admin/verify/{table}?uid&verified — same visibility effect, but no audit entry. `fallbackUsed` tells the UI.
 */
export const ZEAL_KINDS = {
  IMAGE: { label: "Photo posts", collection: "/staticZeal", table: "static_zeal", supervisorEntity: "staticZeal" },
  VIDEO: { label: "Video reels", collection: "/videoZeal", table: "video_zeal", supervisorEntity: "videoZeal" },
};

/** action → resulting `verified` value (mirrors supervisor-service). */
export const MODERATION_ACTIONS = {
  approve: { label: "Approve", verified: true, needsReason: false },
  reject: { label: "Reject", verified: false, needsReason: true },
  block: { label: "Block", verified: false, needsReason: true },
  unblock: { label: "Unblock", verified: true, needsReason: false },
};

const lastAction = (zeal) =>
  (Array.isArray(zeal?.comments) ? zeal.comments : [])
    .filter((c) => c && c.action)
    .sort((a, b) => Number(a.time || 0) - Number(b.time || 0))
    .pop() || null;

/** Moderation state shown in the queue. */
export const moderationState = (zeal) => {
  const last = lastAction(zeal);
  if (zeal?.verified === true) return { key: "PUBLISHED", label: "Published", color: "success", last };
  if (last && ["reject", "block", "remove"].includes(String(last.action).toLowerCase())) return { key: "REJECTED", label: last.action === "block" ? "Blocked" : "Rejected", color: "danger", last };
  return { key: "PENDING", label: "Pending review", color: "warning", last };
};

/** Every post of a kind (admin reads: everyone else's + own), newest first. */
export const fetchAllZeals = async (kind) => {
  const config = ZEAL_KINDS[kind];
  const all = await fetchEntireCollection(config.collection);
  return all.filter((z) => z?.uid).sort((a, b) => Number(b.crdt || b.time || 0) - Number(a.crdt || a.time || 0));
};

const run = async (request, fallback) => {
  const response = await request();
  assertOk(response, fallback);
  return response;
};

/**
 * Applies a moderation action. Returns { fallbackUsed } — true when the audit-trail route wasn't available.
 * A reason is required for reject/block (shown to the author in "My posts").
 */
export const moderateZeal = async (kind, uid, action, reason) => {
  const config = ZEAL_KINDS[kind];
  const spec = MODERATION_ACTIONS[action];
  if (!config || !spec) throw new Error("Unknown moderation action.");
  const comment = String(reason || "").trim() || (spec.needsReason ? "" : `${spec.label}d by admin`);
  if (spec.needsReason && !comment) throw new Error("Add a reason — the author will see it.");
  try {
    await run(() => apiClient.put(`/supervisorOperations/${config.supervisorEntity}/${action}`, null, { params: { uid, comments: comment } }), "We couldn't update this post.");
    return { fallbackUsed: false };
  } catch (err) {
    if (!isMissingGatewayRoute(err)) throw new Error(apiErrorMessage(err, "We couldn't update this post."));
  }
  try {
    await run(() => apiClient.put(`/admin/verify/${config.table}`, null, { params: { uid, verified: String(spec.verified) } }), "We couldn't update this post.");
    return { fallbackUsed: true };
  } catch (err) {
    const message = apiErrorMessage(err, "We couldn't update this post.");
    // admin/verify refuses a no-op ("already has same verified status") — the post is already in that state.
    if (/already has same verified status/i.test(message)) return { fallbackUsed: true };
    throw new Error(message);
  }
};

/** Every member comment on a post, oldest first. */
export const fetchZealComments = (kind, uid) => fetchComments(uid, { table: ZEAL_KINDS[kind].table });

/**
 * Removes one member's comment (abuse, spam): DELETE /comments/{table}/{uid}?userName=<author>. Admin-only on the
 * server; the post's comment count follows. Resolves { alreadyRemoved: true } when the server has no such comment any
 * more (the author or another admin removed it first), so the caller just refreshes.
 */
export const removeZealComment = async (kind, uid, author) => {
  const config = ZEAL_KINDS[kind];
  const fallback = "We couldn't remove this comment.";
  try {
    await run(() => apiClient.delete(`/comments/${config.table}/${encodeURIComponent(uid)}`, { params: { userName: author } }), fallback);
    return { alreadyRemoved: false };
  } catch (err) {
    const message = apiErrorMessage(err, fallback);
    if (/no record found|not found/i.test(message)) return { alreadyRemoved: true };
    throw new Error(message);
  }
};

/** Permanently deletes a post (admins may delete any record through the generic route). */
export const deleteZealAsAdmin = async (kind, uid) => {
  const config = ZEAL_KINDS[kind];
  try {
    await run(() => apiClient.delete(`${config.collection}/${encodeURIComponent(uid)}`), "We couldn't delete this post.");
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't delete this post."));
  }
};
