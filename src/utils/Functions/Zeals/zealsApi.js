import { apiClient, apiErrorMessage, assertOk, responseBody, unwrapFirst, unwrapList } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";

/**
 * Community posts ("zeals"): image posts (`static_zeal`) and video reels (`video_zeal`, HLS via components/HlsVideo).
 *
 * Moderation: posts are pre-moderated. Create stores verified=false (the backend strips client `verified`); an
 * admin approves via /admin/verify/static_zeal, so the public feed shows verified posts only and authors see
 * their own posts with a review state.
 *
 * Feed: GET /zeals/find?type=IMAGE (paged, verified only). The Lambda deployed on dev (2026-12-01) predates the
 * zeals-service fix and answers "Unsupported operation", so we fall back to the generic collection (mine +
 * everyone else's), filtered to verified and paged on the client. Drop the fallback once the fix is deployed.
 *
 * Likes/comments: generic metadata routes keyed by the table name (`static_zeal`), one of each per user
 * (a second comment is refused — the UI edits "your comment" instead).
 */
export const ZEAL_TABLE = "static_zeal";
export const FEED_PAGE_SIZE = 10;
export const MAX_POST_PHOTOS = 5;

const recordTime = (r) => Number(r?.crdt || r?.time || 0);
const isUnsupported = (body) => body?.status === "error" && /unsupported operation/i.test(String(body?.message || ""));

let fallbackCache = null; // { at, items } — verified posts from the generic collection, newest first
const FALLBACK_TTL_MS = 60 * 1000;

const fetchFallbackFeed = async () => {
  if (fallbackCache && Date.now() - fallbackCache.at < FALLBACK_TTL_MS) return fallbackCache.items;
  const all = await fetchEntireCollection(`/staticZeal`);
  const items = all.filter((z) => z?.uid && z.verified === true && photosOf(z).length).sort((a, b) => recordTime(b) - recordTime(a) || String(b.uid).localeCompare(String(a.uid)));
  fallbackCache = { at: Date.now(), items };
  return items;
};

/** One page of the public feed: { items, hasMore }. */
export const fetchFeed = async (pageNo = 0, pageSize = FEED_PAGE_SIZE) => {
  const response = await apiClient.get("/zeals/find", { params: { type: "IMAGE", pageNo, pageSize } });
  const body = responseBody(response);
  if (isUnsupported(body)) {
    const items = await fetchFallbackFeed();
    const start = pageNo * pageSize;
    return { items: items.slice(start, start + pageSize), hasMore: items.length > start + pageSize };
  }
  if (body?.status === "error") throw new Error(body.message || "We couldn't load the feed.");
  const items = unwrapList(response);
  return { items, hasMore: body?.paginationInfo?.hasMore ?? items.length === pageSize };
};

/**
 * One page of video reels: GET /zeals/find?type=VIDEO — the backend returns only approved reels whose
 * transcoding finished. An empty page comes back as status "error" + "No zeals found".
 */
export const fetchReels = async (pageNo = 0, pageSize = FEED_PAGE_SIZE) => {
  const response = await apiClient.get("/zeals/find", { params: { type: "VIDEO", pageNo, pageSize } });
  const body = responseBody(response);
  if (body?.status === "error") {
    if (/no zeals found|no record/i.test(String(body.message || ""))) return { items: [], hasMore: false };
    throw new Error(body.message || "We couldn't load reels.");
  }
  const items = unwrapList(response);
  return { items, hasMore: body?.paginationInfo?.hasMore ?? items.length === pageSize };
};

const httpUrl = (value) => {
  const raw = typeof value === "string" ? value : value?.url;
  try {
    const url = new URL(String(raw || "").trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};
const isHls = (url) => /\.m3u8(\?|$)/i.test(url);

/**
 * What to play for a video reel: the transcoder's HLS master (`processedVideoFile`) first, then an MP4 / HLS file in
 * `files[]`, then the original upload (`videoFile`). Malformed URLs are skipped.
 * → { src, hls: boolean } or null when nothing playable is stored.
 */
export const videoSourceOf = (zeal) => {
  const processed = httpUrl(zeal?.processedVideoFile);
  if (processed) return { src: processed, hls: isHls(processed) };
  const videos = (Array.isArray(zeal?.files) ? zeal.files : [])
    .filter((f) => f && String(f.type || "").toUpperCase() === "VIDEO")
    .map(httpUrl)
    .filter(Boolean);
  const file = videos.find((u) => !isHls(u)) || videos[0] || httpUrl(zeal?.videoFile);
  return file ? { src: file, hls: isHls(file) } : null;
};

export const resetFeedCache = () => {
  fallbackCache = null;
};

/** Image URLs of a post (files[] of { url, type }). */
export const photosOf = (zeal) =>
  (Array.isArray(zeal?.files) ? zeal.files : [])
    .filter((f) => f && f.url && (!f.type || String(f.type).toUpperCase() === "IMAGE"))
    .map((f) => f.url);

/** Review state of my own post: verified → published; a supervisor reject/block/remove → not approved. */
export const zealState = (zeal) => {
  if (zeal?.verified === true) return { key: "PUBLISHED", text: "Published", tone: "ok" };
  const actions = (Array.isArray(zeal?.comments) ? zeal.comments : []).filter((c) => c && c.action);
  const last = actions.sort((a, b) => Number(a.time || 0) - Number(b.time || 0)).pop();
  if (last && ["reject", "block", "remove"].includes(String(last.action).toLowerCase())) {
    return { key: "REJECTED", text: last.comment ? `Not approved: ${last.comment}` : "Not approved", tone: "bad" };
  }
  return { key: "PENDING", text: "Waiting for review", tone: "warn" };
};

/** My posts (default GET scope = mine), newest first. */
export const fetchMyZeals = async () => {
  const response = await apiClient.get("/staticZeal", { params: { pageSize: 100 } });
  const body = responseBody(response);
  if (body?.status === "error" && !/no record/i.test(String(body.message || ""))) throw new Error(body.message || "We couldn't load your posts.");
  return unwrapList(response).filter((z) => z?.uid).sort((a, b) => recordTime(b) - recordTime(a));
};

const write = async (request, fallback) => {
  try {
    const response = await request();
    assertOk(response, fallback);
    return response;
  } catch (err) {
    throw new Error(apiErrorMessage(err, fallback));
  }
};

export const validatePost = ({ title, photos }) => {
  const errors = {};
  if (!String(title || "").trim()) errors.title = "Add a short caption.";
  else if (String(title).trim().length > 120) errors.title = "Keep the caption under 120 characters.";
  if (!Array.isArray(photos) || photos.length === 0) errors.photos = "Add at least one photo.";
  else if (photos.length > MAX_POST_PHOTOS) errors.photos = `Up to ${MAX_POST_PHOTOS} photos.`;
  return errors;
};

export const buildPostPayload = ({ title, description, photos, petUid }) => {
  const body = {
    title: String(title || "").trim(),
    description: String(description || "").trim(),
    files: (photos || []).map((url) => ({ url, type: "IMAGE" })),
  };
  if (petUid) Object.assign(body, { entityType: "pets", entityRef: petUid });
  return body;
};

export const createZeal = async (form) => {
  const response = await write(() => apiClient.post("/staticZeal", buildPostPayload(form)), "We couldn't share your post.");
  resetFeedCache();
  return unwrapFirst(response);
};

export const deleteZeal = async (uid) => {
  await write(() => apiClient.delete(`/staticZeal/${encodeURIComponent(uid)}`), "We couldn't delete this post.");
  resetFeedCache();
};

const metaPath = (kind, uid, table = ZEAL_TABLE) => `/${kind}/${table}/${encodeURIComponent(uid)}`;

/** Like / unlike. "Already liked" counts as success. */
export const setLiked = async (uid, liked) => {
  try {
    const response = liked ? await apiClient.post(metaPath("likes", uid), {}) : await apiClient.delete(metaPath("likes", uid));
    const body = responseBody(response);
    if (body?.status === "error" && !(liked && body.recordAlreadyExists) && !(!liked && /no record/i.test(String(body.message || "")))) {
      throw new Error(body.message || "We couldn't update your like.");
    }
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't update your like."));
  }
};

/** All comments on a post (everyone else's + mine), oldest first. `table`: static_zeal (default) or video_zeal. */
export const fetchComments = async (uid, { table = ZEAL_TABLE } = {}) => {
  const [others, mine] = await Promise.all([
    apiClient.get(metaPath("comments", uid, table), { params: { useQueryFilter: true, pageSize: 100 } }).catch(() => null),
    apiClient.get(metaPath("comments", uid, table), { params: { pageSize: 10 } }).catch(() => null),
  ]);
  const byUser = new Map();
  [...(others ? unwrapList(others) : []), ...(mine ? unwrapList(mine) : [])].forEach((c) => {
    if (c?.userName && String(c.comment || "").trim()) byUser.set(c.userName, c);
  });
  return [...byUser.values()].sort((a, b) => Number(a.crdt || a.time || 0) - Number(b.crdt || b.time || 0));
};

/** Create or edit my comment (one per user per post). */
export const saveMyComment = (uid, text, { exists } = {}) => {
  const comment = String(text || "").trim();
  if (!comment) return Promise.reject(new Error("Write a comment first."));
  if (comment.length > 500) return Promise.reject(new Error("Keep comments under 500 characters."));
  return write(() => (exists ? apiClient.put(metaPath("comments", uid), { comment }) : apiClient.post(metaPath("comments", uid), { comment })), "We couldn't save your comment.");
};

export const deleteMyComment = (uid) => write(() => apiClient.delete(metaPath("comments", uid)), "We couldn't delete your comment.");
