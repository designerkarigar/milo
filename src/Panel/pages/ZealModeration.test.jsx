import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import ZealModeration from "./ZealModeration";
import { deleteZealAsAdmin, fetchAllZeals, fetchZealComments, moderateZeal, removeZealComment } from "../../utils/Functions/Admin/zealModerationApi";
import { containerOf } from "../../testSupport/dom";

jest.mock("react-toastify", () => require("./PetServices/testing/mocks").toastMock());
jest.mock("../../utils/Functions/Api/apiClient", () => require("./PetServices/testing/mocks").apiClientMock());
jest.mock("../../utils/Functions/Others/resolveS3Url", () => ({ resolveS3Url: (u) => `https://cdn.example/${u}` }));
jest.mock("../../components/HlsVideo", () => ({ HlsVideo: ({ src, hls }) => <video data-testid="player" data-src={src} data-hls={String(hls)} /> }));
jest.mock("../../utils/Functions/Admin/zealModerationApi", () => ({
  ...jest.requireActual("../../utils/Functions/Admin/zealModerationApi"),
  fetchAllZeals: jest.fn(),
  moderateZeal: jest.fn(),
  deleteZealAsAdmin: jest.fn(),
  fetchZealComments: jest.fn(),
  removeZealComment: jest.fn(),
}));

const PHOTOS = [
  { uid: "z1", title: "Beach day", description: "Rex at the sea", userName: "asha", crdt: 1700000000000, files: [{ url: "z1.jpg" }, { url: "z1b.jpg" }, null] },
  { uid: "z2", description: "Nap time", verified: true, userName: "bob", comments: [{ action: "approve", comment: "Approved by admin", userName: "admin", time: 5 }] },
  { uid: "z3", verified: false, comments: [{ action: "block", comment: "Spam", time: 9 }, { action: "approve", time: 1 }] },
];
const VIDEOS = [
  { uid: "v1", title: "Zoomies", processingStatus: "COMPLETED", processedVideoFile: "https://cdn/v1/master.m3u8" },
  { uid: "v2", title: "Broken", processingStatus: "FAILED" },
];

const post = (caption) => within(containerOf(screen.getByText(caption), ".card"));
const filter = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  fetchAllZeals.mockImplementation((kind) => Promise.resolve(kind === "VIDEO" ? VIDEOS : PHOTOS));
  moderateZeal.mockResolvedValue({ fallbackUsed: false });
  deleteZealAsAdmin.mockResolvedValue();
  fetchZealComments.mockResolvedValue([
    { userName: "carl", comment: "Lovely!", crdt: 1700000000000 },
    { userName: "spammer", comment: "Buy followers at example.com" },
  ]);
  removeZealComment.mockResolvedValue();
  window.confirm = jest.fn(() => true);
});

describe("comments (Trust & Safety)", () => {
  it("opens a post's comments on demand and removes one after confirmation", async () => {
    render(<ZealModeration />);
    await screen.findByText("Beach day");
    expect(fetchZealComments).not.toHaveBeenCalled();
    fireEvent.click(post("Beach day").getByRole("button", { name: "Comments (0)" }));
    expect(await post("Beach day").findByText("Buy followers at example.com")).toBeInTheDocument();
    expect(fetchZealComments).toHaveBeenCalledWith("IMAGE", "z1");
    expect(post("Beach day").getByRole("button", { name: "Hide comments" })).toHaveAttribute("aria-expanded", "true");

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(post("Beach day").getByRole("button", { name: "Remove spammer's comment" }));
    expect(window.confirm).toHaveBeenCalledWith("Remove spammer's comment? This can't be undone.");
    expect(removeZealComment).not.toHaveBeenCalled();

    fetchZealComments.mockResolvedValueOnce([{ userName: "carl", comment: "Lovely!" }]);
    removeZealComment.mockResolvedValueOnce({ alreadyRemoved: false });
    fireEvent.click(post("Beach day").getByRole("button", { name: "Remove spammer's comment" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Comment removed."));
    expect(removeZealComment).toHaveBeenCalledWith("IMAGE", "z1", "spammer");
    await waitFor(() => expect(post("Beach day").queryByText("Buy followers at example.com")).toBeNull());
    expect(post("Beach day").getByText("Lovely!")).toBeInTheDocument();

    fireEvent.click(post("Beach day").getByRole("button", { name: "Hide comments" }));
    expect(post("Beach day").queryByText("Lovely!")).toBeNull();
  });

  it("shows the comment count, an empty state and removal errors", async () => {
    fetchAllZeals.mockResolvedValue([{ uid: "z9", title: "Counted", summary: { totalComments: 2 } }]);
    render(<ZealModeration />);
    await screen.findByText("Counted");
    fetchZealComments.mockResolvedValueOnce([]);
    fireEvent.click(post("Counted").getByRole("button", { name: "Comments (2)" }));
    expect(await post("Counted").findByText("No comments.")).toBeInTheDocument();
    fireEvent.click(post("Counted").getByRole("button", { name: "Hide comments" }));
    removeZealComment.mockRejectedValueOnce(new Error("User not authorized to perform this operation"));
    fireEvent.click(post("Counted").getByRole("button", { name: "Comments (2)" }));
    fireEvent.click(await post("Counted").findByRole("button", { name: "Remove carl's comment" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("User not authorized to perform this operation"));
    expect(post("Counted").getByRole("button", { name: "Remove carl's comment" })).not.toBeDisabled();

    // Someone else removed it first: say so and refresh the list.
    removeZealComment.mockResolvedValueOnce({ alreadyRemoved: true });
    fetchZealComments.mockResolvedValueOnce([]);
    fireEvent.click(post("Counted").getByRole("button", { name: "Remove carl's comment" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("That comment was already removed."));
    expect(await post("Counted").findByText("No comments.")).toBeInTheDocument();
  });
});

it("shows pending photo posts by default with counts for every state", async () => {
  render(<ZealModeration />);
  expect(await screen.findByText("Beach day")).toBeInTheDocument();
  expect(fetchAllZeals).toHaveBeenCalledWith("IMAGE");
  expect(screen.getByRole("button", { name: "Pending review (1)" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Published (1)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rejected / blocked (1)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "All (3)" })).toBeInTheDocument();
  expect(post("Beach day").getByText("Rex at the sea")).toBeInTheDocument();
  expect(post("Beach day").getByText(/^by asha · .* · 2 photos$/)).toBeInTheDocument();
  expect(post("Beach day").getByRole("img")).toHaveAttribute("src", "https://cdn.example/z1.jpg");
  expect(["Approve", "Reject", "Block", "Delete"].map((n) => post("Beach day").getByRole("button", { name: n }))).toHaveLength(4);
  expect(screen.queryByText("Nap time")).toBeNull();
});

it("published and rejected posts offer the opposite actions and show the last decision", async () => {
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  filter("Published (1)");
  expect(post("Nap time").getByText("Published")).toBeInTheDocument();
  expect(post("Nap time").getByText(/Last action:/)).toHaveTextContent("Last action: approve — “Approved by admin” by admin");
  expect(post("Nap time").queryByRole("button", { name: "Approve" })).toBeNull();
  expect(post("Nap time").getByRole("button", { name: "Block" })).toBeInTheDocument();
  filter("Rejected / blocked (1)");
  expect(post("(no caption)").getByText("Blocked")).toBeInTheDocument();
  expect(post("(no caption)").getByText(/^by unknown · —/)).toBeInTheDocument();
  expect(post("(no caption)").getByRole("button", { name: "Unblock" })).toBeInTheDocument();
  filter("All (3)");
  expect(screen.getAllByRole("button", { name: "Delete" })).toHaveLength(3);
});

it("approving needs no reason; the list refreshes without the loader", async () => {
  fetchAllZeals.mockResolvedValueOnce(PHOTOS).mockResolvedValueOnce(PHOTOS.slice(1));
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  fireEvent.click(post("Beach day").getByRole("button", { name: "Approve" }));
  expect(post("Beach day").getByRole("button", { name: "Reject" })).toBeDisabled();
  expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
  expect(moderateZeal).toHaveBeenCalledWith("IMAGE", "z1", "approve", undefined);
  expect(toast.success).toHaveBeenCalledWith("Approve: done.");
});

it("reject asks for the reason the author will see; cancel backs out", async () => {
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  fireEvent.click(post("Beach day").getByRole("button", { name: "Reject" }));
  const reason = post("Beach day").getByLabelText("Reason (reject) — the author sees this");
  const submit = () => post("Beach day").getAllByRole("button", { name: "Reject" })[0];
  expect(submit()).toBeDisabled();
  fireEvent.change(reason, { target: { value: "  " } });
  expect(submit()).toBeDisabled();
  fireEvent.click(post("Beach day").getByRole("button", { name: "Cancel" }));
  expect(post("Beach day").queryByLabelText(/Reason/)).toBeNull();
  expect(moderateZeal).not.toHaveBeenCalled();
});

it("blocks with a reason; the first fallback save explains the missing audit note once", async () => {
  moderateZeal.mockResolvedValue({ fallbackUsed: true });
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  fireEvent.click(post("Beach day").getByRole("button", { name: "Block" }));
  fireEvent.change(post("Beach day").getByLabelText("Reason (block) — the author sees this"), { target: { value: "Not a pet" } });
  fireEvent.submit(post("Beach day").getByLabelText(/Reason/).form);
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Block: done."));
  expect(moderateZeal).toHaveBeenCalledWith("IMAGE", "z1", "block", "Not a pet");
  expect(toast.info).toHaveBeenCalledWith("Saved without an audit note — the /supervisorOperations route isn't on the API gateway yet.");
  expect(post("Beach day").queryByLabelText(/Reason/)).toBeNull();
  fireEvent.click(post("Beach day").getByRole("button", { name: "Approve" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Approve: done."));
  expect(toast.info).toHaveBeenCalledTimes(1);
});

it("moderation failures are reported and the reason form stays open", async () => {
  moderateZeal.mockRejectedValue(new Error("We couldn't update this post."));
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  fireEvent.click(post("Beach day").getByRole("button", { name: "Reject" }));
  fireEvent.change(post("Beach day").getByLabelText(/Reason/), { target: { value: "Blurry" } });
  fireEvent.submit(post("Beach day").getByLabelText(/Reason/).form);
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't update this post."));
  expect(post("Beach day").getByLabelText(/Reason/)).toHaveValue("Blurry");
});

it("deletes a post only after confirmation", async () => {
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  window.confirm.mockReturnValueOnce(false);
  fireEvent.click(post("Beach day").getByRole("button", { name: "Delete" }));
  expect(window.confirm).toHaveBeenCalledWith("Delete this post permanently? This can't be undone.");
  expect(deleteZealAsAdmin).not.toHaveBeenCalled();
  fireEvent.click(post("Beach day").getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Post deleted."));
  expect(deleteZealAsAdmin).toHaveBeenCalledWith("IMAGE", "z1");
  deleteZealAsAdmin.mockRejectedValueOnce(new Error("Gone already"));
  fireEvent.click(post("Beach day").getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Gone already"));
});

it("video reels play from the transcoded stream, or say there is nothing to play", async () => {
  render(<ZealModeration />);
  await screen.findByText("Beach day");
  fireEvent.click(screen.getByRole("button", { name: "Video reels" }));
  expect(await screen.findByText("Zoomies")).toBeInTheDocument();
  expect(fetchAllZeals).toHaveBeenLastCalledWith("VIDEO");
  expect(screen.getByRole("button", { name: "Video reels" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByTestId("player")).toHaveAttribute("data-src", "https://cdn/v1/master.m3u8");
  expect(screen.getByTestId("player")).toHaveAttribute("data-hls", "true");
  expect(post("Zoomies").getByRole("link", { name: "Open video" })).toHaveAttribute("rel", "noreferrer");
  expect(post("Zoomies").getByText(/Transcoding: COMPLETED/)).toBeInTheDocument();
  expect(post("Broken").getByText("Transcoding: FAILED · no playable video stored")).toBeInTheDocument();
  expect(screen.getAllByTestId("player")).toHaveLength(1);
});

it("load failures are reported", async () => {
  fetchAllZeals.mockRejectedValueOnce(new Error("Forbidden")).mockRejectedValueOnce({});
  render(<ZealModeration />);
  expect(await screen.findByText("Nothing here.")).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledWith("Forbidden");
  fireEvent.click(screen.getByRole("button", { name: "Video reels" }));
  await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("We couldn't load posts."));
});
