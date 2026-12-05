import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "react-toastify";
import { EntityReviews, reviewDate, reviewerName, starText } from "./EntityReviews";
import { useAuth } from "../../contexts/AuthContext";
import { addFavourite, deleteMyMetadata, fetchListingReviews, isMyFavourite, removeFavourite, saveMyReview } from "../../utils/Functions/Metadata/metadataApi";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../utils/Functions/Api/apiClient", () => require("../../testSupport/apiResponses").mockApiClientModule());
jest.mock("../../utils/Functions/Metadata/metadataApi", () => ({
  ...jest.requireActual("../../utils/Functions/Metadata/metadataApi"),
  addFavourite: jest.fn(),
  deleteMyMetadata: jest.fn(),
  fetchListingReviews: jest.fn(),
  isMyFavourite: jest.fn(),
  removeFavourite: jest.fn(),
  saveMyReview: jest.fn(),
}));

const others = [
  { userName: "bob@x.org", rating: 4, review: "Kind staff", user: { firstName: "Bob", lastName: "K" }, crdt: Date.UTC(2026, 10, 2) },
  { userName: "cara@x.org", rating: 5 },
];
const mine = { userName: "me@x.org", rating: 2, review: "Long wait" };
const show = (props = {}) => render(<EntityReviews serviceType="vets" serviceUID="v1" {...props} />);
const region = () => within(screen.getByRole("region", { name: "Reviews" }));
const signedIn = (yes = true) => useAuth.mockReturnValue({ currentUser: yes ? { uid: "u1" } : null });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("username", "me@x.org");
  signedIn();
  fetchListingReviews.mockResolvedValue(others);
  isMyFavourite.mockResolvedValue(false);
  window.confirm = jest.fn(() => true);
});

describe("helpers", () => {
  it("starText rounds and clamps to 0–5", () => {
    expect(starText(3.6)).toBe("★★★★☆");
    expect(starText(9)).toBe("★★★★★");
    expect(starText(-1)).toBe("☆☆☆☆☆");
    expect(starText("x")).toBe("☆☆☆☆☆");
  });

  it("reviewerName and reviewDate", () => {
    expect(reviewerName({ user: { firstName: "Asha" } })).toBe("Asha");
    expect(reviewerName({})).toBe("A Milo member");
    expect(reviewerName(null)).toBe("A Milo member");
    expect(reviewDate({ time: Date.UTC(2026, 0, 15) })).toMatch(/2026/);
    expect(reviewDate({ crdt: "x" })).toBe("");
    expect(reviewDate({})).toBe("");
  });
});

describe("signed out", () => {
  it("asks to log in and loads nothing", () => {
    signedIn(false);
    const onLoginRequired = jest.fn();
    show({ onLoginRequired });
    expect(region().getByText(/Log in to read reviews/)).toBeInTheDocument();
    fireEvent.click(region().getByRole("button", { name: "Log in" }));
    expect(onLoginRequired).toHaveBeenCalledTimes(1);
    expect(fetchListingReviews).not.toHaveBeenCalled();
  });

  it("without a login handler there is no button", () => {
    signedIn(false);
    show();
    expect(region().queryByRole("button")).toBeNull();
  });
});

describe("signed in", () => {
  it("shows the average, count and each review", async () => {
    show();
    expect(region().getByText("Loading reviews…")).toBeInTheDocument();
    expect(await region().findByText("4.5")).toBeInTheDocument();
    expect(fetchListingReviews).toHaveBeenCalledWith("vets", "v1");
    expect(isMyFavourite).toHaveBeenCalledWith("vets", "v1");
    expect(region().getByText("(2 reviews)")).toBeInTheDocument();
    expect(region().getByText("Bob K")).toBeInTheDocument();
    expect(region().getByText("A Milo member")).toBeInTheDocument();
    expect(region().getByLabelText("4 out of 5")).toBeInTheDocument();
    expect(region().getByText("Kind staff")).toBeInTheDocument();
    expect(region().getByRole("button", { name: "Write a review" })).toBeInTheDocument();
    expect(region().queryByRole("button", { name: "Delete my review" })).toBeNull();
  });

  it("no reviews yet; a failed load shows none", async () => {
    fetchListingReviews.mockResolvedValueOnce([{ userName: "x", rating: 0 }]);
    const { unmount } = show();
    expect(await region().findByText("No reviews yet.")).toBeInTheDocument();
    unmount();
    fetchListingReviews.mockRejectedValueOnce(new Error("down"));
    show();
    expect(await region().findByText("No reviews yet.")).toBeInTheDocument();
  });

  it("one review is singular, and mine is shown as You", async () => {
    fetchListingReviews.mockResolvedValue([mine]);
    show();
    expect(await region().findByText("(1 review)")).toBeInTheDocument();
    expect(region().getByText("You")).toBeInTheDocument();
    expect(region().getByRole("button", { name: "Edit my review" })).toBeInTheDocument();
  });

  it("posts a new review once a rating is chosen", async () => {
    saveMyReview.mockResolvedValue({});
    show();
    fireEvent.click(await region().findByRole("button", { name: "Write a review" }));
    const post = region().getByRole("button", { name: "Post review" });
    expect(post).toBeDisabled();
    fireEvent.click(region().getByRole("radio", { name: "4 stars" }));
    expect(region().getByRole("radio", { name: "4 stars" })).toHaveAttribute("aria-checked", "true");
    expect(region().getByRole("radio", { name: "1 star" })).toHaveAttribute("aria-checked", "false");
    fireEvent.change(region().getByLabelText("Your review"), { target: { value: "Great" } });
    fetchListingReviews.mockResolvedValue([...others, { userName: "me@x.org", rating: 4, review: "Great" }]);
    fireEvent.click(post);
    expect(region().getByRole("button", { name: "Saving…" })).toBeDisabled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Thanks for your review!"));
    expect(saveMyReview).toHaveBeenCalledWith("vets", "v1", { rating: 4, review: "Great" }, { exists: false });
    expect(await region().findByText("You")).toBeInTheDocument();
    expect(region().queryByLabelText("Your review")).toBeNull();
  });

  it("edits my review starting from what I wrote; Cancel discards", async () => {
    fetchListingReviews.mockResolvedValue([mine, ...others]);
    saveMyReview.mockRejectedValueOnce(new Error("Too long")).mockResolvedValueOnce({});
    show();
    fireEvent.click(await region().findByRole("button", { name: "Edit my review" }));
    expect(region().getByLabelText("Your review")).toHaveValue("Long wait");
    expect(region().getByRole("radio", { name: "2 stars" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(region().getByRole("button", { name: "Update review" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too long"));
    expect(region().getByLabelText("Your review")).toBeInTheDocument();
    fireEvent.click(region().getByRole("button", { name: "Update review" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Review updated."));
    expect(saveMyReview).toHaveBeenLastCalledWith("vets", "v1", { rating: 2, review: "Long wait" }, { exists: true });

    fireEvent.click(await region().findByRole("button", { name: "Edit my review" }));
    fireEvent.click(region().getByRole("button", { name: "Cancel" }));
    expect(region().queryByLabelText("Your review")).toBeNull();
  });

  it("deletes my review after confirming", async () => {
    fetchListingReviews.mockResolvedValue([mine]);
    deleteMyMetadata.mockRejectedValueOnce(new Error("Try later")).mockResolvedValueOnce({});
    show();
    const del = await region().findByRole("button", { name: "Delete my review" });
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(del);
    expect(deleteMyMetadata).not.toHaveBeenCalled();
    fireEvent.click(del);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try later"));
    fetchListingReviews.mockResolvedValue([]);
    fireEvent.click(region().getByRole("button", { name: "Delete my review" }));
    expect(region().getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Review deleted."));
    expect(deleteMyMetadata).toHaveBeenLastCalledWith("reviews", "vets", "v1");
    expect(await region().findByText("No reviews yet.")).toBeInTheDocument();
  });

  it("saves to and removes from favourites", async () => {
    addFavourite.mockResolvedValue({});
    removeFavourite.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({});
    show();
    const fav = await region().findByRole("button", { name: "♡ Save to favourites" });
    expect(fav).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(fav);
    expect(await region().findByRole("button", { name: "♥ Saved" })).toHaveAttribute("aria-pressed", "true");
    expect(addFavourite).toHaveBeenCalledWith("vets", "v1");
    fireEvent.click(region().getByRole("button", { name: "♥ Saved" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Offline"));
    expect(region().getByRole("button", { name: "♥ Saved" })).toBeEnabled();
    fireEvent.click(region().getByRole("button", { name: "♥ Saved" }));
    expect(await region().findByRole("button", { name: "♡ Save to favourites" })).toBeInTheDocument();
    expect(removeFavourite).toHaveBeenCalledWith("vets", "v1");
  });

  it("a favourite lookup failure just shows it as not saved", async () => {
    isMyFavourite.mockRejectedValue(new Error("down"));
    show();
    expect(await region().findByText("4.5")).toBeInTheDocument();
    expect(region().getByRole("button", { name: "♡ Save to favourites" })).toBeInTheDocument();
  });

  it("an already-saved listing starts as saved", async () => {
    isMyFavourite.mockResolvedValue(true);
    show();
    expect(await region().findByRole("button", { name: "♥ Saved" })).toBeInTheDocument();
  });

  it("without a listing id nothing is loaded", () => {
    show({ serviceUID: "" });
    expect(fetchListingReviews).not.toHaveBeenCalled();
  });
});
