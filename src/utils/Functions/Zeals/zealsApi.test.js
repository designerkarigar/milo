import {
  buildPostPayload,
  createZeal,
  deleteMyComment,
  deleteZeal,
  fetchComments,
  fetchFeed,
  fetchMyZeals,
  fetchReels,
  photosOf,
  resetFeedCache,
  saveMyComment,
  setLiked,
  validatePost,
  zealState,
} from "./zealsApi";
import { apiClient } from "../Api/apiClient";
import { fetchEntireCollection } from "../Api/fetchEntireCollection";
import { errorResponse, httpError, okResponse } from "../../../testSupport/apiResponses";

jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../Api/fetchEntireCollection", () => ({ fetchEntireCollection: jest.fn() }));

const post = (uid, extra = {}) => ({ uid, verified: true, crdt: 0, files: [{ url: `${uid}.jpg`, type: "IMAGE" }], ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  resetFeedCache();
});

describe("feed", () => {
  it("pages the verified feed from /zeals/find", async () => {
    apiClient.get.mockResolvedValue(okResponse([post("a")], { paginationInfo: { hasMore: true } }));
    await expect(fetchFeed(2, 5)).resolves.toEqual({ items: [post("a")], hasMore: true });
    expect(apiClient.get).toHaveBeenCalledWith("/zeals/find", { params: { type: "IMAGE", pageNo: 2, pageSize: 5 } });
    apiClient.get.mockResolvedValue(okResponse([post("a"), post("b")]));
    await expect(fetchFeed(0, 2)).resolves.toMatchObject({ hasMore: true }); // full page → maybe more
  });

  it("falls back to the generic collection (verified, with photos, newest first) when /zeals/find is unsupported, and caches it", async () => {
    apiClient.get.mockResolvedValue(errorResponse("Unsupported operation."));
    fetchEntireCollection.mockResolvedValue([
      post("old", { crdt: 1 }), post("new", { crdt: 9 }), post("pending", { verified: false }), { uid: "nophoto", verified: true, files: [] }, post("tie-a", { crdt: 1 }),
    ]);
    const first = await fetchFeed(0, 2);
    expect(first.items.map((z) => z.uid)).toEqual(["new", "tie-a"]);
    expect(first.hasMore).toBe(true);
    const second = await fetchFeed(1, 2);
    expect(second).toEqual({ items: [expect.objectContaining({ uid: "old" })], hasMore: false });
    expect(fetchEntireCollection).toHaveBeenCalledTimes(1);
  });

  it("other feed errors are thrown", async () => {
    apiClient.get.mockResolvedValue(errorResponse("DB down"));
    await expect(fetchFeed()).rejects.toThrow("DB down");
    apiClient.get.mockResolvedValue(errorResponse(""));
    await expect(fetchFeed()).rejects.toThrow("We couldn't load the feed.");
  });

  it("reels: an empty page is not an error; other errors are", async () => {
    apiClient.get.mockResolvedValue(errorResponse("No zeals found"));
    await expect(fetchReels()).resolves.toEqual({ items: [], hasMore: false });
    apiClient.get.mockResolvedValue(errorResponse("boom"));
    await expect(fetchReels()).rejects.toThrow("boom");
    apiClient.get.mockResolvedValue(errorResponse(""));
    await expect(fetchReels()).rejects.toThrow("We couldn't load reels.");
    apiClient.get.mockResolvedValue(okResponse([{ uid: "r1" }], { paginationInfo: { hasMore: false } }));
    await expect(fetchReels(0, 1)).resolves.toEqual({ items: [{ uid: "r1" }], hasMore: false });
    expect(apiClient.get).toHaveBeenLastCalledWith("/zeals/find", { params: { type: "VIDEO", pageNo: 0, pageSize: 1 } });
  });
});

describe("posts", () => {
  it("photosOf keeps image files (untyped counts as image)", () => {
    expect(photosOf({ files: [{ url: "a" }, { url: "b", type: "video" }, { type: "IMAGE" }, null, { url: "c", type: "image" }] })).toEqual(["a", "c"]);
    expect(photosOf(null)).toEqual([]);
  });

  it("review state: published, rejected by the latest moderation action, else pending", () => {
    expect(zealState({ verified: true }).key).toBe("PUBLISHED");
    expect(zealState({ comments: [{ action: "approve", time: 1 }, { action: "Reject", time: 2, comment: "blurry" }] }))
      .toEqual({ key: "REJECTED", text: "Not approved: blurry", tone: "bad" });
    expect(zealState({ comments: [{ action: "remove", time: 1 }] }).text).toBe("Not approved");
    expect(zealState({ comments: [{ action: "block", time: 1 }, { action: "approve", time: 2 }, { note: "x" }] }).key).toBe("PENDING");
    expect(zealState(null).key).toBe("PENDING");
  });

  it("validates caption and photo count", () => {
    expect(validatePost({ title: " ", photos: [] })).toEqual({ title: "Add a short caption.", photos: "Add at least one photo." });
    expect(validatePost({ title: "x".repeat(121), photos: Array(6).fill("p") })).toEqual({ title: "Keep the caption under 120 characters.", photos: "Up to 5 photos." });
    expect(validatePost({ title: "Hi", photos: ["p"] })).toEqual({});
  });

  it("payload: trimmed text, image files, optional pet link; never a client `verified`", () => {
    expect(buildPostPayload({ title: " Hi ", description: " d ", photos: ["a"], petUid: "p1", verified: true }))
      .toEqual({ title: "Hi", description: "d", files: [{ url: "a", type: "IMAGE" }], entityType: "pets", entityRef: "p1" });
    expect(buildPostPayload({})).toEqual({ title: "", description: "", files: [] });
  });

  it("my posts: newest first; 'no record' is an empty list, other errors throw", async () => {
    apiClient.get.mockResolvedValue(okResponse([{ uid: "a", crdt: 1 }, { uid: "b", time: 5 }, { title: "no uid" }]));
    await expect(fetchMyZeals()).resolves.toEqual([{ uid: "b", time: 5 }, { uid: "a", crdt: 1 }]);
    apiClient.get.mockResolvedValue(errorResponse("No Record found"));
    await expect(fetchMyZeals()).resolves.toEqual([]);
    apiClient.get.mockResolvedValue(errorResponse("boom"));
    await expect(fetchMyZeals()).rejects.toThrow("boom");
  });

  it("create/delete write and reset the cached fallback feed", async () => {
    apiClient.get.mockResolvedValue(errorResponse("Unsupported operation."));
    fetchEntireCollection.mockResolvedValue([post("a")]);
    await fetchFeed();
    apiClient.post.mockResolvedValue(okResponse([{ uid: "new" }]));
    await expect(createZeal({ title: "t", photos: ["p"] })).resolves.toEqual({ uid: "new" });
    await fetchFeed();
    expect(fetchEntireCollection).toHaveBeenCalledTimes(2);
    apiClient.delete.mockResolvedValue(okResponse(null));
    await deleteZeal("a/b");
    expect(apiClient.delete).toHaveBeenCalledWith("/staticZeal/a%2Fb");
    apiClient.delete.mockResolvedValue(errorResponse(""));
    await expect(deleteZeal("x")).rejects.toThrow("We couldn't delete this post.");
  });
});

describe("likes and comments", () => {
  it("like / unlike; 'already liked' and 'nothing to unlike' are fine", async () => {
    apiClient.post.mockResolvedValue(okResponse(null));
    await setLiked("z1", true);
    expect(apiClient.post).toHaveBeenCalledWith("/likes/static_zeal/z1", {});
    apiClient.post.mockResolvedValue(errorResponse("exists", { recordAlreadyExists: true }));
    await expect(setLiked("z1", true)).resolves.toBeUndefined();
    apiClient.delete.mockResolvedValue(errorResponse("No Record found"));
    await expect(setLiked("z1", false)).resolves.toBeUndefined();
    apiClient.delete.mockResolvedValue(errorResponse("denied"));
    await expect(setLiked("z1", false)).rejects.toThrow("denied");
    apiClient.post.mockRejectedValue(httpError(500, {}, ""));
    await expect(setLiked("z1", true)).rejects.toThrow("We couldn't update your like.");
  });

  it("comments: everyone's + mine, one per user (mine wins), blanks dropped, oldest first; failures tolerated", async () => {
    apiClient.get
      .mockResolvedValueOnce(okResponse([{ userName: "bob", comment: "nice", crdt: 2 }, { userName: "me", comment: "old", crdt: 1 }, { userName: "eve", comment: " " }]))
      .mockResolvedValueOnce(okResponse([{ userName: "me", comment: "edited", crdt: 3 }]));
    await expect(fetchComments("z1")).resolves.toEqual([{ userName: "bob", comment: "nice", crdt: 2 }, { userName: "me", comment: "edited", crdt: 3 }]);
    apiClient.get.mockRejectedValue(new Error("down"));
    await expect(fetchComments("z1")).resolves.toEqual([]);
  });

  it("save/delete my comment: validation, then POST for new or PUT for an edit", async () => {
    await expect(saveMyComment("z1", " ")).rejects.toThrow("Write a comment first.");
    await expect(saveMyComment("z1", "x".repeat(501))).rejects.toThrow("Keep comments under 500 characters.");
    apiClient.post.mockResolvedValue(okResponse(null));
    apiClient.put.mockResolvedValue(okResponse(null));
    await saveMyComment("z1", " hi ");
    expect(apiClient.post).toHaveBeenCalledWith("/comments/static_zeal/z1", { comment: "hi" });
    await saveMyComment("z1", "edit", { exists: true });
    expect(apiClient.put).toHaveBeenCalledWith("/comments/static_zeal/z1", { comment: "edit" });
    apiClient.delete.mockResolvedValue(errorResponse(""));
    await expect(deleteMyComment("z1")).rejects.toThrow("We couldn't delete your comment.");
  });
});
