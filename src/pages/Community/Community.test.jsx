import React from "react";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Community } from "./Community";
import { useAuth } from "../../contexts/AuthContext";
import { getPets } from "../../utils/Functions/Pets/getPets";
import { uploadPetImageToFirebase } from "../../utils/Functions/Pets/uploadPetImageToFirebase";
import { createZeal, deleteMyComment, deleteZeal, fetchComments, fetchFeed, fetchMyZeals, fetchReels, saveMyComment, setLiked } from "../../utils/Functions/Zeals/zealsApi";
import { fetchUserDisplayNames } from "../../utils/Functions/Users/userDisplayNames";
import { toast } from "react-toastify";
import { currentLocation, renderRoute } from "../../testSupport/renderRoute";
import { fileInputs } from "../../testSupport/dom";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../components/Navbar", () => () => null);
jest.mock("../../components/Footer", () => () => null);
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock("../../components/ReportUser/ReportUserButton", () => ({ ReportUserButton: () => null }));
jest.mock("../../components/HlsVideo", () => ({ HlsVideo: ({ src, hls }) => <video aria-label={hls ? "HLS reel" : "Reel"} src={src} /> }));
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => u }));
jest.mock("../../utils/Functions/Pets/getPets", () => ({ getPets: jest.fn() }));
jest.mock("../../utils/Functions/Pets/uploadPetImageToFirebase", () => ({ uploadPetImageToFirebase: jest.fn() }));
jest.mock("../../utils/Functions/Users/userDisplayNames", () => ({ fetchUserDisplayNames: jest.fn() }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Zeals/zealsApi", () => ({
  ...jest.requireActual("../../utils/Functions/Zeals/zealsApi"),
  createZeal: jest.fn(),
  deleteMyComment: jest.fn(),
  deleteZeal: jest.fn(),
  fetchComments: jest.fn(),
  fetchFeed: jest.fn(),
  fetchMyZeals: jest.fn(),
  fetchReels: jest.fn(),
  saveMyComment: jest.fn(),
  setLiked: jest.fn(),
}));

const post = (uid, over = {}) => ({ uid, userName: "ravi", title: `Post ${uid}`, description: `About ${uid}`, crdt: Date.UTC(2026, 10, 20), files: [{ url: `https://img/${uid}.jpg`, type: "IMAGE" }], summary: { totalLikes: 1, totalComments: 0, userLikes: [] }, ...over });
const open = (url = "/community") => renderRoute(<Community />, { url, path: "/community" });
const article = (name) => within(screen.getByRole("article", { name }));
const image = (name = "photo.jpg", type = "image/jpeg") => new File(["x"], name, { type });

beforeEach(() => {
  localStorage.setItem("username", "asha");
  useAuth.mockReturnValue({ currentUser: { uid: "u1" } });
  fetchFeed.mockResolvedValue({ items: [post("z1"), post("z2", { summary: { totalLikes: 2, totalComments: 1, userLikes: ["asha"] } })], hasMore: false });
  fetchUserDisplayNames.mockImplementation((userNames) => Promise.resolve(Object.fromEntries(userNames.map((u) => [u, u === "asha" ? "You" : `Name of ${u}`]))));
  fetchMyZeals.mockResolvedValue([]);
  fetchReels.mockResolvedValue({ items: [], hasMore: false });
  getPets.mockResolvedValue([{ uid: "p1", name: "Bruno" }, { uid: "p2" }, { name: "no uid" }]);
  window.confirm = jest.fn(() => true);
});

afterEach(() => localStorage.clear());

it("guests are sent to sign in", () => {
  useAuth.mockReturnValue({ currentUser: null });
  open();
  expect(currentLocation()).toMatch(/^\/home\?signin=1/);
});

describe("feed", () => {
  it("shows approved posts with author, date, photos and counts", async () => {
    open();
    const z1 = await screen.findByRole("article", { name: "Post z1" });
    expect(within(z1).getByText("About z1")).toBeInTheDocument();
    expect(within(z1).getByRole("img", { name: "Post z1 (1 of 1)" })).toHaveAttribute("src", "https://img/z1.jpg");
    expect(await within(z1).findByText("Name of ravi")).toBeInTheDocument();
    expect(within(z1).getByText(/2026/)).toBeInTheDocument();
    expect(within(z1).getByRole("button", { name: "♡ 1 like" })).toHaveAttribute("aria-pressed", "false");
    expect(article("Post z2").getByRole("button", { name: "♥ 2 likes" })).toHaveAttribute("aria-pressed", "true");
    expect(article("Post z2").getByRole("button", { name: "💬 1 comment" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Feed" })).toHaveAttribute("aria-selected", "true");
  });

  it("likes and unlikes optimistically; a failed like rolls back", async () => {
    setLiked.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Like failed"));
    open();
    const z1 = within(await screen.findByRole("article", { name: "Post z1" }));
    fireEvent.click(z1.getByRole("button", { name: "♡ 1 like" }));
    expect(z1.getByRole("button", { name: "♥ 2 likes" })).toBeDisabled(); // optimistic, request in flight
    await waitFor(() => expect(z1.getByRole("button", { name: "♥ 2 likes" })).toBeEnabled());
    expect(setLiked).toHaveBeenCalledWith("z1", true);
    fireEvent.click(z1.getByRole("button", { name: "♥ 2 likes" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Like failed"));
    expect(z1.getByRole("button", { name: "♥ 2 likes" })).toBeEnabled();
    expect(setLiked).toHaveBeenLastCalledWith("z1", false);
  });

  it("load more appends the next page without duplicates", async () => {
    fetchFeed.mockResolvedValueOnce({ items: [post("z1")], hasMore: true }).mockResolvedValueOnce({ items: [post("z1"), post("z3", { title: "", files: [] })], hasMore: false });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("article", { name: "Post" })).toBeInTheDocument();
    expect(fetchFeed).toHaveBeenLastCalledWith(1);
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("empty and failing feeds", async () => {
    fetchFeed.mockResolvedValueOnce({ items: [], hasMore: false });
    open();
    expect(await screen.findByText("No posts yet — be the first to share your pet!")).toBeInTheDocument();
    cleanup();
    fetchFeed.mockRejectedValueOnce(new Error(""));
    open();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load the feed."));
  });
});

describe("comments", () => {
  const openComments = async () => {
    open();
    const z1 = within(await screen.findByRole("article", { name: "Post z1" }));
    fireEvent.click(z1.getByRole("button", { name: "💬 0 comments" }));
    return z1;
  };

  it("lists comments and lets me post one", async () => {
    fetchComments.mockResolvedValueOnce([{ userName: "ravi", comment: "Cute!" }]).mockResolvedValueOnce([{ userName: "ravi", comment: "Cute!" }, { userName: "asha", comment: "Thanks" }]);
    saveMyComment.mockResolvedValue({});
    const z1 = await openComments();
    expect(await z1.findByText(/Cute!/)).toBeInTheDocument();
    expect(z1.getByRole("button", { name: "💬 1 comment" })).toHaveAttribute("aria-expanded", "true");
    expect(z1.getByRole("button", { name: "Post" })).toBeDisabled();
    fireEvent.change(z1.getByLabelText("Your comment"), { target: { value: "Thanks" } });
    fireEvent.click(z1.getByRole("button", { name: "Post" }));
    expect(await z1.findByText(/Thanks/)).toBeInTheDocument();
    expect(saveMyComment).toHaveBeenCalledWith("z1", "Thanks", { exists: false });
    expect(z1.getByText("You")).toBeInTheDocument();
    expect(z1.queryByLabelText("Your comment")).toBeNull(); // one comment per person
    expect(z1.getByRole("button", { name: "💬 2 comments" })).toBeInTheDocument();
  });

  it("edits and deletes my comment", async () => {
    const mine = [{ userName: "asha", comment: "Nice" }];
    fetchComments.mockResolvedValueOnce(mine).mockResolvedValueOnce([{ userName: "asha", comment: "Very nice" }]).mockResolvedValueOnce([]);
    saveMyComment.mockResolvedValue({});
    deleteMyComment.mockResolvedValue({});
    const z1 = await openComments();
    fireEvent.click(await z1.findByRole("button", { name: "Edit" }));
    expect(z1.getByLabelText("Your comment")).toHaveValue("Nice");
    fireEvent.click(z1.getByRole("button", { name: "Cancel" }));
    expect(z1.queryByLabelText("Your comment")).toBeNull();

    fireEvent.click(z1.getByRole("button", { name: "Edit" }));
    fireEvent.change(z1.getByLabelText("Your comment"), { target: { value: "Very nice" } });
    fireEvent.click(z1.getByRole("button", { name: "Save" }));
    expect(await z1.findByText(/Very nice/)).toBeInTheDocument();
    expect(saveMyComment).toHaveBeenCalledWith("z1", "Very nice", { exists: true });

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(z1.getByRole("button", { name: "Delete" }));
    expect(deleteMyComment).not.toHaveBeenCalled();
    fireEvent.click(z1.getByRole("button", { name: "Delete" }));
    expect(await z1.findByText("No comments yet.")).toBeInTheDocument();
    expect(deleteMyComment).toHaveBeenCalledWith("z1");
  });

  it("comment errors are reported; a failed load shows no comments", async () => {
    fetchComments.mockResolvedValueOnce([{ userName: "asha", comment: "Hi" }]);
    saveMyComment.mockRejectedValue(new Error("Too long"));
    deleteMyComment.mockRejectedValue(new Error("Delete failed"));
    const z1 = await openComments();
    fireEvent.click(await z1.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Delete failed"));
    fireEvent.click(z1.getByRole("button", { name: "Edit" }));
    fireEvent.click(z1.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too long"));
    cleanup();

    fetchComments.mockRejectedValueOnce(new Error("down"));
    await openComments();
    expect(await screen.findByText("No comments yet.")).toBeInTheDocument();
  });

  it("hiding comments", async () => {
    fetchComments.mockResolvedValue([]);
    const z1 = await openComments();
    await z1.findByText("No comments yet.");
    fireEvent.click(z1.getByRole("button", { name: "💬 0 comments" }));
    expect(z1.queryByText("No comments yet.")).toBeNull();
  });
});

describe("reels", () => {
  it("plays approved videos only, with author names, and pages", async () => {
    fetchReels
      .mockResolvedValueOnce({
        items: [
          { uid: "v1", userName: "ravi", title: "Zoomies", description: "Morning run", processedVideoFile: "https://cdn/v1/index.m3u8" },
          { uid: "v2", userName: "neha", files: [{ type: "VIDEO", url: "https://cdn/v2.mp4" }] },
          { uid: "v3", title: "No video" },
          { title: "No uid", videoFile: "https://cdn/x.mp4" },
        ],
        hasMore: true,
      })
      .mockResolvedValueOnce({ items: [{ uid: "v2", files: [{ type: "VIDEO", url: "https://cdn/v2.mp4" }] }, { uid: "v4", videoFile: "https://cdn/v4.mp4" }], hasMore: false });
    open("/community?tab=reels");
    expect(await screen.findByText("Zoomies")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Reels" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("HLS reel")).toHaveAttribute("src", "https://cdn/v1/index.m3u8");
    expect(await screen.findByText("· Name of ravi")).toBeInTheDocument();
    expect(screen.getByText("Morning run")).toBeInTheDocument();
    expect(screen.queryByText("No video")).toBeNull();
    expect(screen.getAllByText("Reel")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(screen.getAllByText("Reel")).toHaveLength(2));
    expect(fetchReels).toHaveBeenLastCalledWith(1);
  });

  it("empty and failing reels", async () => {
    open("/community?tab=reels");
    expect(await screen.findByText("No reels yet.")).toBeInTheDocument();
    cleanup();
    fetchReels.mockRejectedValueOnce(new Error("Reels down"));
    open("/community?tab=reels");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Reels down"));
    cleanup();
    fetchReels.mockRejectedValueOnce(new Error(""));
    open("/community?tab=reels");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't load reels."));
  });
});

describe("my posts", () => {
  const mine = [
    post("m1", { verified: true, summary: { totalLikes: 3, totalComments: 2 } }),
    post("m2", { title: "", description: "", comments: [{ action: "approve", time: 1 }, { action: "reject", comment: "Blurry", time: 2 }] }),
    post("m3", { files: [], comments: [{ action: "block", time: 5 }] }),
    post("m4"),
  ];

  it("shows each post's review state", async () => {
    fetchMyZeals.mockResolvedValue(mine);
    open("/community?tab=mine");
    expect(await screen.findByText("Published")).toBeInTheDocument();
    expect(screen.getByText("3 likes · 2 comments")).toBeInTheDocument();
    expect(screen.getByText("Not approved: Blurry")).toBeInTheDocument();
    expect(screen.getByText("Not approved")).toBeInTheDocument();
    expect(screen.getByText("Waiting for review")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Post (1 of 1)" })).toBeInTheDocument();
  });

  it("deletes a post after confirming and refreshes quietly", async () => {
    fetchMyZeals.mockResolvedValueOnce(mine).mockResolvedValueOnce(mine.slice(1));
    deleteZeal.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Delete failed"));
    open("/community?tab=mine");
    await screen.findByText("Published");
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    expect(deleteZeal).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    await waitFor(() => expect(screen.queryByText("Published")).toBeNull());
    expect(deleteZeal).toHaveBeenCalledWith("m1");
    expect(toast.success).toHaveBeenCalledWith("Post deleted.");
    expect(screen.queryByText("Loading…")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Delete failed"));
    expect(screen.getAllByRole("button", { name: "Delete" })[0]).toBeEnabled();
  });

  it("empty and failing lists", async () => {
    open("/community?tab=mine");
    expect(await screen.findByText("You haven't posted yet.")).toBeInTheDocument();
    cleanup();
    fetchMyZeals.mockRejectedValueOnce(new Error("Posts down"));
    open("/community?tab=mine");
    expect(await screen.findByText("You haven't posted yet.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Posts down");
  });

  it("switching tabs updates the URL", async () => {
    open();
    await screen.findByRole("article", { name: "Post z1" });
    fireEvent.click(screen.getByRole("tab", { name: "My posts" }));
    expect(await screen.findByText("You haven't posted yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Feed" }));
    expect(await screen.findByRole("article", { name: "Post z1" })).toBeInTheDocument();
  });
});

describe("composer", () => {
  it("validates, uploads photos and shares a post, then shows my posts", async () => {
    uploadPetImageToFirebase.mockImplementation(({ file }) => Promise.resolve(`https://fb/${file.name}`));
    createZeal.mockResolvedValue({});
    open("/community?new=1");
    expect(screen.queryByRole("button", { name: "+ New post" })).toBeNull();
    expect(await screen.findByRole("option", { name: "Bruno" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "My pet" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "no uid" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Share post" }));
    expect(screen.getByText("Add a short caption.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one photo.")).toBeInTheDocument();
    expect(createZeal).not.toHaveBeenCalled();

    fireEvent.change(fileInputs()[0], { target: { files: [image("a.jpg"), new File(["x"], "doc.pdf", { type: "application/pdf" }), image("b.jpg")] } });
    expect(await screen.findByRole("img", { name: "Upload 2 of 2" })).toHaveAttribute("src", "https://fb/b.jpg");
    expect(uploadPetImageToFirebase).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(screen.getByRole("img", { name: "Upload 1 of 1" })).toHaveAttribute("src", "https://fb/b.jpg");

    fireEvent.change(screen.getByLabelText(/Caption/), { target: { value: "Bruno at the beach" } });
    fireEvent.change(screen.getByLabelText("Tell the story"), { target: { value: "Sunny day" } });
    fireEvent.change(screen.getByLabelText("Which pet?"), { target: { value: "p1" } });
    fireEvent.click(screen.getByRole("button", { name: "Share post" }));

    await waitFor(() => expect(screen.getByRole("tab", { name: "My posts" })).toHaveAttribute("aria-selected", "true"));
    expect(createZeal).toHaveBeenCalledWith({ title: "Bruno at the beach", description: "Sunny day", photos: ["https://fb/b.jpg"], petUid: "p1" });
    expect(toast.success).toHaveBeenCalledWith("Shared! Your post appears in the feed once it's reviewed.");
    expect(screen.queryByRole("button", { name: "Share post" })).toBeNull();
  });

  it("photo limit, upload errors and non-images", async () => {
    uploadPetImageToFirebase.mockImplementation(({ file }) => (file.name === "bad.jpg" ? Promise.reject(new Error("")) : Promise.resolve(`https://fb/${file.name}`)));
    getPets.mockRejectedValue(new Error("down"));
    open("/community?new=1");
    await screen.findByRole("button", { name: "Share post" });
    expect(screen.queryByLabelText("Which pet?")).toBeNull();

    fireEvent.change(fileInputs()[0], { target: { files: [new File(["x"], "a.txt", { type: "text/plain" })] } });
    expect(uploadPetImageToFirebase).not.toHaveBeenCalled();

    fireEvent.change(fileInputs()[0], { target: { files: [1, 2, 3, 4, 5, 6].map((n) => image(`${n}.jpg`)) } });
    expect(await screen.findByRole("img", { name: "Upload 5 of 5" })).toBeInTheDocument();
    expect(uploadPetImageToFirebase).toHaveBeenCalledTimes(5);
    expect(fileInputs()).toHaveLength(0); // limit reached

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    fireEvent.change(fileInputs()[0], { target: { files: [image("bad.jpg")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Photo upload failed."));
  });

  it("a failed share keeps the form; cancel closes it", async () => {
    uploadPetImageToFirebase.mockResolvedValue("https://fb/a.jpg");
    createZeal.mockRejectedValue(new Error("Moderation queue full"));
    open();
    await screen.findByRole("article", { name: "Post z1" });
    fireEvent.click(screen.getByRole("button", { name: "+ New post" }));
    fireEvent.change(screen.getByLabelText(/Caption/), { target: { value: "Hi" } });
    fireEvent.change(fileInputs()[0], { target: { files: [image("a.jpg")] } });
    await screen.findByRole("img", { name: "Upload 1 of 1" });
    fireEvent.click(screen.getByRole("button", { name: "Share post" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Moderation queue full"));
    expect(screen.getByLabelText(/Caption/)).toHaveValue("Hi");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Share post" })).toBeNull();
  });
});
